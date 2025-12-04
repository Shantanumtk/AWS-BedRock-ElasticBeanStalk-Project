#!/bin/bash
set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Bedrock AI Backend - Deployment${NC}"
echo -e "${GREEN}========================================${NC}"

APP_NAME="${APP_NAME:-bedrock-ai-api}"
ENV_NAME="${ENV_NAME:-bedrock-ai-api-env}"
REGION="${AWS_REGION:-us-east-1}"
PLATFORM="Python 3.11 running on 64bit Amazon Linux 2023"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
VENV_DIR="$PROJECT_DIR/.venv"

# Setup virtual environment
setup_venv() {
    if [ ! -d "$VENV_DIR" ]; then
        echo -e "${YELLOW}Creating virtual environment...${NC}"
        python3 -m venv "$VENV_DIR"
    fi
    source "$VENV_DIR/bin/activate"
    echo -e "${GREEN}✓ Virtual environment activated${NC}"
}

check_prerequisites() {
    echo -e "\n${YELLOW}Checking prerequisites...${NC}"
    
    # Check for Python3
    if ! command -v python3 &> /dev/null; then
        echo -e "${RED}Python3 not found. Please install Python 3.${NC}"
        exit 1
    fi
    
    # Check for AWS CLI
    if ! command -v aws &> /dev/null; then
        echo -e "${RED}AWS CLI not found. Install it with: brew install awscli${NC}"
        exit 1
    fi
    
    # Setup venv first
    setup_venv
    
    # Check for EB CLI (install in venv if not found)
    if ! command -v eb &> /dev/null; then
        echo -e "${YELLOW}EB CLI not found. Installing in virtual environment...${NC}"
        pip install --upgrade pip
        pip install awsebcli
        echo -e "${GREEN}✓ EB CLI installed${NC}"
    fi
    
    # Verify eb is available
    if ! command -v eb &> /dev/null; then
        echo -e "${RED}EB CLI installation failed. Please install manually.${NC}"
        exit 1
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        echo -e "${RED}AWS credentials not configured. Run: aws configure${NC}"
        exit 1
    fi
    
    echo -e "${GREEN}✓ All prerequisites met${NC}"
}

init_eb() {
    echo -e "\n${YELLOW}Initializing Elastic Beanstalk...${NC}"
    cd "$PROJECT_DIR/backend"
    
    if [ ! -d ".elasticbeanstalk" ]; then
        eb init "$APP_NAME" --platform "$PLATFORM" --region "$REGION"
    fi
    
    echo -e "${GREEN}✓ EB initialized${NC}"
}

create_iam_role() {
    echo -e "\n${YELLOW}Setting up IAM role for Bedrock access...${NC}"
    
    ROLE_NAME="bedrock-ai-eb-role"
    POLICY_NAME="BedrockInvokePolicy"
    
    # Check if role exists
    if ! aws iam get-role --role-name "$ROLE_NAME" &> /dev/null; then
        # Create trust policy
        cat > /tmp/trust-policy.json << TRUSTEOF
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Principal": {
                "Service": "ec2.amazonaws.com"
            },
            "Action": "sts:AssumeRole"
        }
    ]
}
TRUSTEOF
        
        aws iam create-role \
            --role-name "$ROLE_NAME" \
            --assume-role-policy-document file:///tmp/trust-policy.json
        
        echo -e "${GREEN}✓ IAM role created${NC}"
    else
        echo -e "${YELLOW}Role $ROLE_NAME already exists${NC}"
    fi
    
    # Get account ID
    ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
    POLICY_ARN="arn:aws:iam::${ACCOUNT_ID}:policy/$POLICY_NAME"
    
    # Create policy if it doesn't exist
    if ! aws iam get-policy --policy-arn "$POLICY_ARN" &> /dev/null; then
        aws iam create-policy \
            --policy-name "$POLICY_NAME" \
            --policy-document file://"$PROJECT_DIR/infrastructure/bedrock-policy.json"
        echo -e "${GREEN}✓ Bedrock policy created${NC}"
    fi
    
    # Attach policies
    aws iam attach-role-policy \
        --role-name "$ROLE_NAME" \
        --policy-arn "$POLICY_ARN" 2>/dev/null || true
    
    aws iam attach-role-policy \
        --role-name "$ROLE_NAME" \
        --policy-arn "arn:aws:iam::aws:policy/AWSElasticBeanstalkWebTier" 2>/dev/null || true
    
    # Create instance profile if needed
    if ! aws iam get-instance-profile --instance-profile-name "$ROLE_NAME" &> /dev/null; then
        aws iam create-instance-profile --instance-profile-name "$ROLE_NAME"
        echo -e "${YELLOW}Waiting for instance profile to be ready...${NC}"
        sleep 10
        aws iam add-role-to-instance-profile \
            --instance-profile-name "$ROLE_NAME" \
            --role-name "$ROLE_NAME"
        echo -e "${GREEN}✓ Instance profile created${NC}"
    fi
    
    echo "$ROLE_NAME"
}

create_environment() {
    echo -e "\n${YELLOW}Creating/Updating Elastic Beanstalk environment...${NC}"
    
    cd "$PROJECT_DIR/backend"
    
    ROLE_NAME=$(create_iam_role)
    
    # Check if environment exists
    if eb status "$ENV_NAME" &> /dev/null; then
        echo -e "${YELLOW}Environment $ENV_NAME already exists. Updating...${NC}"
        eb deploy "$ENV_NAME"
    else
        echo -e "${YELLOW}Creating new environment...${NC}"
        eb create "$ENV_NAME" \
            --instance-profile "$ROLE_NAME" \
            --region "$REGION" \
            --single \
            --timeout 20
    fi
    
    echo -e "${GREEN}✓ Environment ready${NC}"
}

get_url() {
    eb status "$ENV_NAME" 2>/dev/null | grep "CNAME:" | awk '{print $2}'
}

main() {
    check_prerequisites
    
    echo -e "\n${YELLOW}Note: Make sure you have enabled Bedrock models in AWS Console:${NC}"
    echo "  - Claude 3 Haiku, Sonnet, 3.5 Sonnet"
    echo "  - Amazon Titan Text Express"
    echo "  - Llama 3 8B Instruct"
    echo ""
    echo "Visit: https://${REGION}.console.aws.amazon.com/bedrock/home?region=${REGION}#/modelaccess"
    echo ""
    read -p "Press Enter to continue (or Ctrl+C to cancel)..."
    
    init_eb
    create_environment
    
    URL=$(get_url)
    
    echo -e "\n${GREEN}========================================${NC}"
    echo -e "${GREEN}  Deployment Complete!${NC}"
    echo -e "${GREEN}========================================${NC}"
    echo -e "\nAPI URL: ${YELLOW}http://${URL}${NC}"
    echo -e "\nEndpoints:"
    echo -e "  - Health:   http://${URL}/api/health"
    echo -e "  - Models:   http://${URL}/api/models"
    echo -e "  - Generate: http://${URL}/api/generate"
    echo -e "  - Docs:     http://${URL}/docs"
    echo -e "\nNext steps:"
    echo -e "  1. Update frontend .env: NEXT_PUBLIC_API_URL=http://${URL}"
    echo -e "  2. Deploy frontend to Vercel or Amplify"
}

main "$@"