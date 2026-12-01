export const PRODUCTS = [
  {
    id: "orchestrator",
    name: "Xatun Orchestrator",
    tagline: "Autonomous Agentic Swarm Coordinator",
    category: "Core Engine",
    badge: "Flagship",
    priceMonthly: 79,
    priceAnnual: 63,
    description: "Coordinate distributed AI agents with deterministic state machines, automatic retry backoffs, and cross-model consensus pipelines.",
    longDescription: "Xatun Orchestrator is the backbone for high-throughput autonomous agents. It manages multi-agent swarms, resolves hallucination conflicts through consensus protocols, and coordinates tool execution with millisecond precision across distributed clusters.",
    features: [
      "Dynamic DAG workflow scheduler",
      "Sub-agent lifecycle & isolation sandboxes",
      "Realtime WebSocket event streaming",
      "Automatic failover & checkpoint recovery",
      "Zero-overhead telemetry tracing"
    ],
    specs: {
      latency: "< 8ms dispatch",
      concurrency: "50,000+ active workers",
      models: "Gemini 2.5/3, Claude 3.7, GPT-4.5, Llama 3",
      compliance: "SOC2 Type II, ISO 27001"
    },
    popularity: 98,
    icon: "Cpu"
  },
  {
    id: "vector-mesh",
    name: "Xatun Vector Mesh",
    tagline: "Sub-millisecond Hybrid Retrieval Engine",
    category: "Data & Storage",
    badge: "Ultra Low Latency",
    priceMonthly: 119,
    priceAnnual: 95,
    description: "Global memory fabric delivering hybrid dense-sparse vector search, graph-relational context mapping, and multi-tenant isolation.",
    longDescription: "Vector Mesh bridges distributed operational databases and LLM inference. It combines HNSW indexing with BM25 keyword matching and graph topology, ensuring the right context arrives at the inference layer in single-digit milliseconds.",
    features: [
      "Hybrid HNSW + BM25 reciprocal rank fusion",
      "Graph-augmented context traversal",
      "Instant schema-less embedding generation",
      "Global edge cache replication",
      "Encrypted tenant isolation partitions"
    ],
    specs: {
      latency: "< 3.2ms p99",
      capacity: "10 Billion vectors / cluster",
      dimensions: "Up to 4096 dim native",
      indexing: "Real-time streaming index"
    },
    popularity: 95,
    icon: "Database"
  },
  {
    id: "edge-gateway",
    name: "Xatun Edge Gateway",
    tagline: "Globally Distributed Model Proxy & Router",
    category: "Infrastructure",
    badge: "Network",
    priceMonthly: 59,
    priceAnnual: 47,
    description: "Intelligent inference proxy that dynamically routes queries across edge nodes, maximizes token cache hits, and drops latency by 60%.",
    longDescription: "Deploy model inference across 300+ global edge locations. Edge Gateway automatically negotiates rate limits, executes prompt semantic caching, and provides smart fallbacks between foundational models.",
    features: [
      "Semantic prompt cache with 85% cache-hit rates",
      "Dynamic provider failover & load balancing",
      "Token bucket rate limiting & DDoS filtering",
      "Streaming SSE & WebTransport multiplexing",
      "Granular cost accounting per API key"
    ],
    specs: {
      latency: "< 14ms global TTFB",
      edgeNodes: "320+ Edge Locations",
      throughput: "120,000 req/sec peak",
      availability: "99.999% SLA"
    },
    popularity: 92,
    icon: "Network"
  },
  {
    id: "guardrails",
    name: "Xatun Guardrails",
    tagline: "Real-time AI Safety & Regulatory Compliance",
    category: "Security",
    badge: "Enterprise",
    priceMonthly: 149,
    priceAnnual: 119,
    description: "Inline safety policy enforcement, PII masking, jailbreak defense, and automated audit trails for regulated industries.",
    longDescription: "Ensure enterprise compliance before tokens hit public endpoints. Guardrails inspects input prompts and output generations for confidential data leakage, prompt injections, toxic patterns, and regulatory non-compliance in under 4ms.",
    features: [
      "Dynamic PII & secret token anonymization",
      "Multi-modal jailbreak & adversarial scanner",
      "EU AI Act & HIPAA compliance reporting",
      "Custom regex & semantic policy engine",
      "Immutable cryptographic audit log"
    ],
    specs: {
      latency: "< 4.1ms scanning overhead",
      regulations: "HIPAA, GDPR, CCPA, EU AI Act",
      accuracy: "99.87% benchmark detection",
      integrations: "Slack, PagerDuty, Datadog"
    },
    popularity: 89,
    icon: "ShieldCheck"
  },
  {
    id: "synthetic-fabric",
    name: "Xatun Synthetic Fabric",
    tagline: "High-Fidelity Evaluation & Training Data Gen",
    category: "Developer Tools",
    badge: "New",
    priceMonthly: 89,
    priceAnnual: 71,
    description: "Generate synthetic domain-specific datasets, benchmark model accuracy, and run automated regression tests against agent prompts.",
    longDescription: "Supercharge your model fine-tuning and CI/CD pipelines with high-fidelity synthetic data. Synthesize realistic edge-case scenarios, validate edge behavior, and measure drift before deploying agents to production.",
    features: [
      "Domain ontology conditioned generation",
      "Differential privacy differential preservation",
      "CI/CD regression assertion test suites",
      "Automated prompt drift detection",
      "Export to Parquet, JSONL, HuggingFace"
    ],
    specs: {
      throughput: "1M tokens / minute synthesis",
      fidelityScore: "0.94 vs ground truth",
      formats: "JSONL, Arrow, Parquet, CSV",
      evalMetrics: "BLEU, ROUGE, BERTScore, LLM-as-judge"
    },
    popularity: 86,
    icon: "Sparkles"
  },
  {
    id: "observability",
    name: "Xatun Telemetry Pulse",
    tagline: "Full-Stack LLM Tracing & Token Analytics",
    category: "Developer Tools",
    badge: "Popular",
    priceMonthly: 69,
    priceAnnual: 55,
    description: "Deep flame graphs for multi-hop agent reasoning, token budget allocations, latency bottlenecks, and cost attribution.",
    longDescription: "Gain complete transparency into agent execution traces. Trace every tool invocation, vector retrieval, and prompt expansion with nanosecond timestamps, OpenTelemetry exports, and intelligent anomaly detection.",
    features: [
      "OpenTelemetry native trace ingestion",
      "Visual flamegraph for multi-agent loops",
      "Token spending analytics per team / project",
      "Anomaly alerts for infinite loop detection",
      "Session replay with step-by-step diffs"
    ],
    specs: {
      storage: "1 Year raw trace retention",
      protocols: "OTLP, HTTP, gRPC",
      dashboards: "Custom Grafana & Web UI",
      alertLatency: "< 500ms trigger time"
    },
    popularity: 94,
    icon: "Activity"
  }
];

export const TESTIMONIALS = [
  {
    name: "Elena Rostova",
    role: "VP of Engineering",
    company: "Aether Dynamics",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    content: "Xatun cut our multi-agent pipeline latency from 1.8s down to 240ms. The deterministic orchestration engine eliminated 99% of our state synchronization race conditions in production.",
    stat: "7.5x Faster Workflows"
  },
  {
    name: "Marcus Vance",
    role: "Head of AI Infrastructure",
    company: "FinScale Labs",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    content: "The Edge Gateway's semantic caching alone saves us $32,000 every single month on frontier model token bills. It paid for itself within the first 48 hours of rollout.",
    stat: "$32k/mo Saved"
  },
  {
    name: "Akihiro Tanaka",
    role: "Chief Architect",
    company: "HyperCloud Global",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
    content: "Running Next.js 16 App Router on top of Xatun's microservices is an engineering dream. Everything works with zero friction and sub-second static + streaming hydration.",
    stat: "99.999% Availability"
  }
];

export const PRICING_TIERS = [
  {
    id: "developer",
    name: "Developer",
    badge: "Solo Creators",
    description: "Perfect for indie hackers and developers prototyping next-gen AI workflows.",
    monthlyPrice: 29,
    annualPrice: 24,
    features: [
      "Up to 500,000 workflow executions / mo",
      "2 Concurrent autonomous agent workers",
      "100k Vector hybrid search queries",
      "Community Discord & Github support",
      "7-day trace retention",
      "Shared Edge Gateway routing"
    ],
    cta: "Start Free Trial",
    highlight: false
  },
  {
    id: "pro",
    name: "Professional",
    badge: "Most Popular",
    description: "Designed for scaling startups and fast-moving software engineering teams.",
    monthlyPrice: 99,
    annualPrice: 79,
    features: [
      "Up to 5,000,000 workflow executions / mo",
      "25 Concurrent autonomous agent workers",
      "2M Vector hybrid search queries",
      "Dedicated semantic prompt caching",
      "30-day full flamegraph trace retention",
      "Priority 24/7 Slack & ticket support",
      "Role-based access control (RBAC)",
      "Automated CI/CD compliance checks"
    ],
    cta: "Deploy Pro Now",
    highlight: true
  },
  {
    id: "enterprise",
    name: "Enterprise Grid",
    badge: "Maximum Power",
    description: "Custom dedicated clusters with sovereign guarantees, SLAs, and custom model weights.",
    monthlyPrice: 399,
    annualPrice: 319,
    features: [
      "Unlimited workflow executions",
      "Unlimited concurrent agent workers",
      "Dedicated private Vector Mesh instances",
      "Custom fine-tuned guardrails & policies",
      "1-Year raw trace retention & audit logs",
      "15-Minute SLA & Dedicated Solutions Architect",
      "Self-hosted VPC or hybrid cloud deployment",
      "Custom SOC2 / HIPAA compliance reports"
    ],
    cta: "Contact Architecture Team",
    highlight: false
  }
];

export const STATS = [
  { label: "Active Agent Runs", value: "1.4B+", change: "+42% this month" },
  { label: "p99 Execution Latency", value: "< 14ms", change: "Fastest globally" },
  { label: "Token Cost Reduction", value: "68%", change: "Via smart semantic caching" },
  { label: "Production Uptime", value: "99.999%", change: "Zero unplanned downtime" }
];
