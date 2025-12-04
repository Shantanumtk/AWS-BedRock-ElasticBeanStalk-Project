# **AWS Bedrock AI App Deployment (Backend + Frontend)**

## **1. Backend Deployment (Initial Setup)**

* Navigate to deploy scripts directory:

  ```bash
  cd ~/bedrock-ai-app/scripts
  ```
* Deploy backend:

  ```bash
  ./deploy-backend.sh
  ```
* Ensure AWS credentials are configured:

  ```bash
  aws configure
  ```

---

## **2. Configure IAM & Create Elastic Beanstalk Environment**

* Navigate to project root:

  ```bash
  cd ~/bedrock-ai-app && source .venv/bin/activate
  ```
* Enter backend folder:

  ```bash
  cd backend
  ```
* Create EB config directory:

  ```bash
  mkdir -p .ebextensions
  ```
* Create IAM Profile Config:

  ```bash
  cat > .ebextensions/02_iam.config << 'EOF'
  option_settings:
    aws:autoscaling:launchconfiguration:
      IamInstanceProfile: bedrock-ai-eb-role
  EOF
  ```
* Create EB Environment:

  ```bash
  eb create bedrock-ai-api-env-3 --region us-east-1 --single --timeout 20
  ```

---

## **3. Attach IAM Bedrock Role to EC2 Instance**

* Get EC2 instance ID:

  ```bash
  aws ec2 describe-instances \
    --filters "Name=tag:elasticbeanstalk:environment-name,Values=bedrock-ai-api-env-3" \
    --query 'Reservations[*].Instances[*].InstanceId' --output text
  ```
* Check profile association:

  ```bash
  aws ec2 describe-iam-instance-profile-associations \
    --filters "Name=instance-id,Values=i-03ec3b7b4f4b69a52"
  ```
* Replace with Bedrock Execution Role:

  ```bash
  aws ec2 replace-iam-instance-profile-association \
    --association-id iip-assoc-0fbfaa00dab4edc67 \
    --iam-instance-profile Name=bedrock-ai-eb-role
  ```
* Reboot EC2 to apply:

  ```bash
  aws ec2 reboot-instances --instance-ids i-03ec3b7b4f4b69a52
  ```

---

## **4. Validate Backend API**

Run tests:

```bash
curl http://bedrock-ai-api-env-3.eba-jex8nbxg.us-east-1.elasticbeanstalk.com/
curl http://bedrock-ai-api-env-3.eba-jex8nbxg.us-east-1.elasticbeanstalk.com/api/health
curl http://bedrock-ai-api-env-3.eba-jex8nbxg.us-east-1.elasticbeanstalk.com/api/models
```

| Endpoint      | Function                 |
| ------------- | ------------------------ |
| `/`           | Base response check      |
| `/api/health` | Server uptime & status   |
| `/api/models` | Lists AWS Bedrock models |

---

## **5. Run Frontend UI (Next.js)**

* Move into frontend:

  ```bash
  cd ~/bedrock-ai-app/frontend
  ```
* Create API environment variable:

  ```bash
  echo "NEXT_PUBLIC_API_URL=http://bedrock-ai-api-env-3.eba-jex8nbxg.us-east-1.elasticbeanstalk.com" > .env.local
  ```
* Install dependencies:

  ```bash
  npm install
  ```
* Start Development Server:

  ```bash
  npm run dev
  ```

Frontend Live at: **[http://localhost:3000](http://localhost:3000)**

---

## **Architecture Summary**

```
Next.js Frontend → Elastic Beanstalk API → AWS Bedrock Models
```

