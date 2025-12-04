'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import { 
  Send, Sparkles, Settings2, Zap, MessageSquare,
  RefreshCw, Copy, Check, ChevronDown, Bot, User, Trash2
} from 'lucide-react'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  model?: string
}

interface Model {
  model_id: string
  name: string
  description: string
  max_tokens: number
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [selectedModel, setSelectedModel] = useState('anthropic.claude-3-haiku-20240307-v1:0')
  const [models, setModels] = useState<Model[]>([])
  const [showSettings, setShowSettings] = useState(false)
  const [temperature, setTemperature] = useState(0.7)
  const [maxTokens, setMaxTokens] = useState(2048)
  const [systemPrompt, setSystemPrompt] = useState('You are a helpful, harmless, and honest AI assistant.')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [isStreaming, setIsStreaming] = useState(true)
  const [showModelDropdown, setShowModelDropdown] = useState(false)
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fetchModels = async () => {
      try {
        const response = await fetch(`${API_URL}/api/models`)
        if (response.ok) setModels(await response.json())
      } catch (error) {
        console.error('Failed to fetch models:', error)
        setModels([
          { model_id: 'anthropic.claude-3-haiku-20240307-v1:0', name: 'Claude 3 Haiku', description: 'Fast and efficient', max_tokens: 4096 },
          { model_id: 'anthropic.claude-3-sonnet-20240229-v1:0', name: 'Claude 3 Sonnet', description: 'Balanced performance', max_tokens: 4096 },
          { model_id: 'anthropic.claude-3-5-sonnet-20240620-v1:0', name: 'Claude 3.5 Sonnet', description: 'Most capable', max_tokens: 4096 },
        ])
      }
    }
    fetchModels()
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowModelDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`
    }
  }, [input])

  const generateId = () => `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`

  const copyToClipboard = async (content: string, id: string) => {
    await navigator.clipboard.writeText(content)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!input.trim() || isLoading) return

    const userMessage: Message = { id: generateId(), role: 'user', content: input.trim(), timestamp: new Date() }
    setMessages(prev => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    const conversationHistory = messages.map(m => ({ role: m.role, content: m.content }))

    try {
      if (isStreaming && selectedModel.includes('anthropic')) {
        const response = await fetch(`${API_URL}/api/generate/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: userMessage.content, model_id: selectedModel, max_tokens: maxTokens,
            temperature, system_prompt: systemPrompt, conversation_history: conversationHistory,
          }),
        })

        if (!response.ok) throw new Error('Stream request failed')

        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        const assistantMessage: Message = { id: generateId(), role: 'assistant', content: '', timestamp: new Date(), model: selectedModel }
        setMessages(prev => [...prev, assistantMessage])

        while (reader) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = decoder.decode(value)
          for (const line of chunk.split('\n')) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6)
              if (data === '[DONE]') continue
              try {
                const parsed = JSON.parse(data)
                if (parsed.text) {
                  setMessages(prev => prev.map(m => m.id === assistantMessage.id ? { ...m, content: m.content + parsed.text } : m))
                }
              } catch {}
            }
          }
        }
      } else {
        const response = await fetch(`${API_URL}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: userMessage.content, model_id: selectedModel, max_tokens: maxTokens,
            temperature, system_prompt: systemPrompt, conversation_history: conversationHistory,
          }),
        })

        if (!response.ok) throw new Error((await response.json()).detail || 'Request failed')
        const data = await response.json()
        setMessages(prev => [...prev, { id: generateId(), role: 'assistant', content: data.response, timestamp: new Date(), model: selectedModel }])
      }
    } catch (error) {
      setMessages(prev => [...prev, { id: generateId(), role: 'assistant', content: `Error: ${error instanceof Error ? error.message : 'Something went wrong.'}`, timestamp: new Date() }])
    } finally {
      setIsLoading(false)
    }
  }, [input, isLoading, isStreaming, maxTokens, messages, selectedModel, systemPrompt, temperature])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit() }
  }

  const selectedModelInfo = models.find(m => m.model_id === selectedModel)

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border/50 backdrop-blur-xl bg-void/80 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent to-purple-600 flex items-center justify-center glow">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-void"></div>
            </div>
            <div>
              <h1 className="font-display font-bold text-xl gradient-text">Bedrock AI Studio</h1>
              <p className="text-xs text-text-secondary">Powered by AWS Bedrock</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative" ref={dropdownRef}>
              <button onClick={() => setShowModelDropdown(!showModelDropdown)} className="flex items-center gap-2 px-4 py-2 bg-surface border border-border rounded-lg hover:border-accent/50 transition-all">
                <Zap className="w-4 h-4 text-accent" />
                <span className="text-sm font-medium">{selectedModelInfo?.name || 'Select Model'}</span>
                <ChevronDown className={`w-4 h-4 text-text-secondary transition-transform ${showModelDropdown ? 'rotate-180' : ''}`} />
              </button>
              {showModelDropdown && (
                <div className="absolute right-0 mt-2 w-72 bg-surface border border-border rounded-xl shadow-2xl overflow-hidden">
                  {models.map((model) => (
                    <button key={model.model_id} onClick={() => { setSelectedModel(model.model_id); setShowModelDropdown(false) }}
                      className={`w-full px-4 py-3 text-left hover:bg-surface-light transition-colors ${selectedModel === model.model_id ? 'bg-accent/10 border-l-2 border-accent' : ''}`}>
                      <div className="font-medium text-sm">{model.name}</div>
                      <div className="text-xs text-text-secondary mt-0.5">{model.description}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button onClick={() => setShowSettings(!showSettings)} className={`p-2.5 rounded-lg border transition-all ${showSettings ? 'bg-accent text-white border-accent' : 'bg-surface border-border hover:border-accent/50'}`}>
              <Settings2 className="w-5 h-5" />
            </button>
            <button onClick={() => setMessages([])} className="p-2.5 rounded-lg bg-surface border border-border hover:border-red-500/50 hover:text-red-400 transition-all">
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        {showSettings && (
          <div className="border-t border-border/50 bg-surface/50 backdrop-blur-xl">
            <div className="max-w-5xl mx-auto px-4 py-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-2">Temperature: {temperature.toFixed(1)}</label>
                  <input type="range" min="0" max="1" step="0.1" value={temperature} onChange={(e) => setTemperature(parseFloat(e.target.value))} className="w-full accent-accent" />
                  <div className="flex justify-between text-xs text-text-secondary mt-1"><span>Precise</span><span>Creative</span></div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-2">Max Tokens: {maxTokens}</label>
                  <input type="range" min="256" max="4096" step="256" value={maxTokens} onChange={(e) => setMaxTokens(parseInt(e.target.value))} className="w-full accent-accent" />
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={isStreaming} onChange={(e) => setIsStreaming(e.target.checked)} className="w-4 h-4 rounded accent-accent" />
                    <span className="text-sm">Enable Streaming</span>
                  </label>
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-sm font-medium text-text-secondary mb-2">System Prompt</label>
                <textarea value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} rows={2} className="w-full px-4 py-3 bg-void border border-border rounded-lg text-sm resize-none focus:border-accent transition-colors" />
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 overflow-hidden">
        <div className="max-w-5xl mx-auto h-full flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-6">
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center max-w-md">
                  <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-accent/20 to-purple-600/20 border border-accent/30 flex items-center justify-center">
                    <MessageSquare className="w-10 h-10 text-accent" />
                  </div>
                  <h2 className="font-display text-2xl font-bold mb-3">Start a Conversation</h2>
                  <p className="text-text-secondary mb-6">Ask anything. Powered by AWS Bedrock with multiple foundation models.</p>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {['Explain quantum computing', 'Write a haiku', 'Debug my code'].map((s) => (
                      <button key={s} onClick={() => setInput(s)} className="px-4 py-2 bg-surface border border-border rounded-full text-sm hover:border-accent/50 transition-all">{s}</button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((message) => (
                  <div key={message.id} className={`flex gap-4 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}>
                    <div className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${message.role === 'user' ? 'bg-accent' : 'bg-gradient-to-br from-purple-600 to-pink-600'}`}>
                      {message.role === 'user' ? <User className="w-5 h-5 text-white" /> : <Bot className="w-5 h-5 text-white" />}
                    </div>
                    <div className={`flex-1 max-w-[80%] ${message.role === 'user' ? 'text-right' : ''}`}>
                      <div className={`inline-block px-5 py-4 rounded-2xl ${message.role === 'user' ? 'bg-accent text-white rounded-tr-sm' : 'bg-surface border border-border rounded-tl-sm'}`}>
                        <div className={`message-content ${message.role === 'user' ? 'text-white' : ''}`}>
                          {message.role === 'assistant' ? <ReactMarkdown>{message.content}</ReactMarkdown> : message.content}
                        </div>
                      </div>
                      {message.role === 'assistant' && (
                        <div className="flex items-center gap-2 mt-2 text-xs text-text-secondary">
                          {message.model && <span className="px-2 py-0.5 bg-surface rounded-full">{models.find(m => m.model_id === message.model)?.name || message.model}</span>}
                          <button onClick={() => copyToClipboard(message.content, message.id)} className="p-1 hover:text-accent transition-colors">
                            {copiedId === message.id ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isLoading && (
                  <div className="flex gap-4">
                    <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-purple-600 to-pink-600 flex items-center justify-center">
                      <Bot className="w-5 h-5 text-white" />
                    </div>
                    <div className="bg-surface border border-border rounded-2xl rounded-tl-sm px-5 py-4">
                      <div className="typing-indicator flex gap-1"><span></span><span></span><span></span></div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-border/50 bg-void/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 py-4">
          <form onSubmit={handleSubmit} className="relative">
            <div className="relative bg-surface border border-border rounded-2xl focus-within:border-accent/50 transition-colors overflow-hidden">
              <textarea ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown}
                placeholder="Type your message... (Shift+Enter for new line)" rows={1} disabled={isLoading}
                className="w-full px-5 py-4 pr-14 bg-transparent resize-none text-text-primary placeholder:text-text-secondary/50 disabled:opacity-50" />
              <button type="submit" disabled={!input.trim() || isLoading} className="absolute right-3 bottom-3 p-2 bg-accent rounded-xl text-white disabled:opacity-50 hover:bg-accent-glow transition-colors btn-glow">
                {isLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              </button>
            </div>
          </form>
          <p className="text-center text-xs text-text-secondary mt-3">AI responses may be inaccurate. Verify important information.</p>
        </div>
      </footer>
    </div>
  )
}
