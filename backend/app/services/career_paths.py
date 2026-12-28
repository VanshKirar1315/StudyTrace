"""Career path outlines (our own wording). Path list inspired by underratedcoder.com/roadmap."""

import hashlib

def T(line):
    out=[]
    for part in line.split('|'):
        name,subs=part.split(':',1)
        out.append((name.strip(),[s.strip() for s in subs.split(';')]))
    return out
P=[]
def path(slug,name,line,*phases): P.append((slug,name,line,{n:T(t) for n,t in phases}))

path('dsa','DSA','Patterns for coding rounds',
('1. Get ready','One language: syntax and functions; standard library; input and output|Complexity: Big O; space cost; comparing solutions|Memory and OOP: references; classes; recursion stack'),
('2. Linear structures','Arrays and strings: traversal; prefix sum; frequency counting|Hashing: hash map; hash set; grouping|Stacks and queues: monotonic stack; deque; BFS queue|Linked lists: fast and slow pointers; reversal; merging'),
('3. Core patterns','Two pointers: opposite ends; same direction|Sliding window: fixed size; variable size|Binary search: sorted arrays; search on the answer|Sorting: merge sort; quick sort; custom order'),
('4. Trees and graphs','Trees: traversals; binary search tree; lowest common ancestor|Heaps and tries: top K; merge K lists; prefix search|Graph basics: adjacency list; BFS; DFS; cycle detection|Graph algorithms: topological sort; Dijkstra; spanning tree; union find'),
('5. Hard patterns','Backtracking: subsets; permutations; N-Queens|Greedy: interval scheduling; exchange argument|Dynamic programming: 1D; grid; knapsack; subsequences|Bit manipulation: XOR tricks; bit masks'),
('6. Interview','Practice: timed sets; mixed revision; mistake log|Mock rounds: explain aloud; edge cases; dry run|Company prep: past questions; basic system design'))

path('ai-ml','AI & ML','Python, maths, then models',
('1. Foundations','Python: OOP; files; virtual environments|Maths: linear algebra; calculus; probability; statistics|Data handling: NumPy; Pandas; cleaning; plots'),
('2. Classic ML','Supervised: linear and logistic regression; trees; ensembles|Unsupervised: clustering; PCA|Evaluation: train and test split; cross-validation; precision and recall|Workflow: scikit-learn pipelines; feature engineering; tuning'),
('3. Deep learning','Neural networks: backpropagation; optimisers; regularisation|Framework: PyTorch; TensorFlow basics|Vision: CNNs; transfer learning|Language: tokenisation; attention; transformers'),
('4. LLM apps','Using models: prompting; Hugging Face; model APIs|Building: embeddings; retrieval; evaluation of answers'),
('5. Ship it','Serving: FastAPI; Docker; cloud deployment|Tracking: experiment logs; MLflow; model versions|System design: data pipeline; monitoring; retraining'),
('6. Projects and jobs','Projects: tabular prediction; image classifier; LLM assistant|Proof: GitHub write-ups; Kaggle; interview revision'))

path('backend-developer','Backend Developer','Servers, databases, deployment',
('1. Foundations','Web basics: HTTP; DNS; TCP/IP|Command line: shell; processes; permissions|Language: Python or Node.js; OOP; error handling|Git: branches; pull requests'),
('2. APIs','REST: routes; status codes; validation; pagination|Other styles: WebSockets; GraphQL basics|Testing: unit tests; API tests'),
('3. Databases','SQL: joins; indexes; transactions; normalisation|PostgreSQL: setup; migrations; ORM|NoSQL: document store; Redis caching'),
('4. Security','Login: password hashing; sessions; JWT; OAuth|Protection: CORS; rate limiting; OWASP Top 10'),
('5. Scale and ship','Delivery: Docker; CI/CD; cloud hosting|Traffic: Nginx; load balancing|Design: monolith and microservices; message queues; serverless'),
('6. Projects and jobs','Projects: notes API with login; chat server; booking system|Proof: live links; API docs; interview revision'))

path('blockchain','Blockchain & Web3','Chains and smart contracts',
('1. Foundations','How chains work: blocks; hashing; consensus|Cryptography: key pairs; digital signatures; wallets|Networks: public and private chains; layer 1 and layer 2'),
('2. Smart contracts','Solidity: types; functions; events; inheritance|Tools: Hardhat; Foundry; test networks|Token standards: ERC-20; ERC-721; ERC-1155|Cost: gas basics; gas optimisation'),
('3. dApps','Frontend: Ethers.js; wallet connection|Storage and data: IPFS; oracles|Use cases: DeFi basics; NFTs'),
('4. Security','Common bugs: reentrancy; access control; unsafe math|Auditing: static analysis; test coverage; reading audit reports'),
('5. Projects and jobs','Projects: voting contract; token with frontend; NFT mint page|Proof: verified contracts; hackathons; write-ups'))

path('cloud-computing','Cloud Computing','Running software on the cloud',
('1. Foundations','Cloud ideas: service models; regions; shared responsibility|Linux: shell; users; services|Networking: IP and subnets; DNS; firewalls'),
('2. Core services','Access: IAM roles; MFA; secrets|Compute: virtual machines; serverless functions; autoscaling|Storage: object; block; backups|Databases: managed SQL; NoSQL; caching'),
('3. Networking on cloud','Private network: VPC; security groups; peering and VPN|Traffic: load balancer; CDN'),
('4. Automate','Containers: Docker; registry; Kubernetes basics|Infrastructure as code: Terraform; state; modules|Pipelines: GitHub Actions; environments'),
('5. Operate','Observability: logs; metrics; alerts|Safety: encryption; disaster recovery|Cost: budgets; right sizing'),
('6. Projects and jobs','Projects: static site with CDN; three-tier app; Terraform setup|Proof: architecture diagrams; one provider certification'))

path('cybersecurity','Cybersecurity','Find and fix weak points',
('1. Foundations','Security ideas: CIA triad; common attacks; laws and standards|Networking: OSI and TCP/IP; DNS; VPN and firewalls|Systems: Linux; Windows; hardening|Scripting: Bash; Python'),
('2. Cryptography and identity','Cryptography: hashing; symmetric and public key; TLS|Identity: MFA; single sign-on; role-based access'),
('3. Testing (legal labs only)','Tools: Nmap; Burp Suite; Kali Linux|Web security: OWASP Top 10; secure coding|Labs: TryHackMe; Hack The Box'),
('4. Defence','Monitoring: logs; SIEM; intrusion detection|Response: incident steps; digital forensics basics|People: phishing awareness; social engineering'),
('5. Cloud and AI security','Cloud: access policies; container security; zero trust|AI risks: prompt injection; data leakage'),
('6. Projects and jobs','Projects: home lab; log analysis report; hardened server|Proof: lab write-ups; Security+ or eJPT; authorised bug bounty'))

path('data-analyst','Data Analyst','Spreadsheets, SQL, dashboards',
('1. Spreadsheets','Excel or Sheets: lookups; pivot tables; charts|Cleaning: Power Query; duplicates; formats|Automation: basic macros'),
('2. SQL','Queries: filtering; grouping; sorting|Combining: joins; subqueries; CTEs|Advanced: window functions; schema reading'),
('3. Statistics','Describe: averages; spread; distributions|Decide: hypothesis testing; A/B testing; linear regression'),
('4. Dashboards','BI tool: Power BI or Tableau; data model; DAX|Design: chart choice; colour; storytelling'),
('5. Python','Pandas: NumPy; cleaning; merging|Plots: Matplotlib; Seaborn|Getting data: APIs; web scraping; simple ETL'),
('6. Projects and jobs','Projects: sales dashboard; SQL case study; exploratory analysis|Proof: GitHub portfolio; SQL and case interviews'))

path('data-engineer','Data Engineer','Pipelines that move data',
('1. Foundations','Programming: Python; SQL; Git|Linux: shell scripts; cron jobs|Advanced SQL: window functions; query plans; optimisation'),
('2. Modelling and storage','Modelling: OLTP and OLAP; star and snowflake schema|Storage: data warehouse; data lake; lakehouse|Files: Parquet; partitioning; clustering'),
('3. Pipelines','Moving data: ETL and ELT; dbt|Orchestration: Airflow; retries; scheduling|Quality: data tests; Great Expectations'),
('4. Big data and streaming','Distributed: Spark; PySpark DataFrames; Hadoop basics|Streaming: Kafka; structured streaming'),
('5. Cloud and delivery','Cloud: object storage; warehouse service; IAM|Delivery: Docker; Terraform; CI/CD'),
('6. Projects and jobs','Projects: daily API pipeline; warehouse model; streaming dashboard|Proof: diagrams; README; SQL and design interviews'))

path('data-science','Data Science','Questions answered with data',
('1. Foundations','Programming: Python; SQL|Maths: statistics; probability; linear algebra; calculus|Getting data: APIs; web scraping'),
('2. Explore','Cleaning: missing values; outliers|Analysis: one and two variables; correlation|Visuals: Matplotlib; Seaborn; Plotly; storytelling'),
('3. Modelling','Methods: regression; classification; clustering; PCA|Features: selection; importance|Evaluation: cross-validation; AUC-ROC; tuning'),
('4. Advanced','Time series: trend and season; ARIMA; forecasting|Deep learning: CNNs; sequence models; transformers|Big data: Spark basics'),
('5. Share results','Apps: Streamlit; dashboards; model API|Communication: experiment design; A/B results; report'),
('6. Projects and jobs','Projects: churn prediction; forecast; text analysis|Proof: notebooks; Kaggle; interview revision'))

path('frontend-developer','Frontend Developer','What users see and touch',
('1. Web basics','Internet: HTTP; DNS; browser|HTML: semantic tags; forms|CSS: selectors; Flexbox; Grid; responsive design'),
('2. JavaScript','Language: types; scope; closures|Browser: DOM; events; fetch|Async: promises; async and await|Tools: Git; npm; Vite'),
('3. React','Core: components; JSX; hooks|State: context; Zustand or Redux|Routing and data: React Router; loading and error states|Styling: Tailwind; component libraries'),
('4. TypeScript and Next.js','TypeScript: types; interfaces; generics basics|Next.js: app router; server rendering; SEO'),
('5. Quality','Testing: unit tests; component tests; browser tests|Speed: Core Web Vitals; lazy loading; code splitting|Accessibility: keyboard use; labels; ARIA'),
('6. Projects and jobs','Projects: portfolio; dashboard; shop front|Proof: deployed links; Lighthouse report; interview revision'))

path('fullstack-developer','Full Stack Developer','One app, front to back',
('1. Web basics','Core: HTML; CSS; JavaScript|Workflow: Git; GitHub'),
('2. Frontend','React: hooks; routing; state|Styling: Tailwind; responsive layout|Talking to server: fetch or Axios; form handling'),
('3. Backend','Server: Node.js; Express; REST design|Login: cookies; JWT; OAuth|Extras: file upload; WebSockets'),
('4. Data','SQL: PostgreSQL; normalisation; ORM|NoSQL: MongoDB basics'),
('5. Ship it','Hosting: Vercel; Render; managed database|Delivery: environment variables; Docker; GitHub Actions|Framework: Next.js'),
('6. Projects and jobs','Projects: task app with login; chat app; store with test payments|Proof: live links; README; interview revision'))

path('mobile-app-developer','Mobile App Developer','Apps for phones',
('1. Pick a track','Cross-platform: Flutter with Dart; React Native with Expo|Native: Kotlin and Jetpack Compose; Swift and SwiftUI|Basics: Git; OOP; async code'),
('2. App screens','UI: layouts; components; lists|Flow: navigation; forms; deep links|State: one state library; loading and error states'),
('3. Data','Network: REST APIs; login|Local: SQLite; key-value storage; offline first|Backend: Firebase or Supabase'),
('4. Device features','Phone: camera; location; notifications|Background: background tasks; permissions'),
('5. Release','Quality: device testing; performance profiling|Publishing: app signing; Play Console; TestFlight; store rules|Delivery: CI/CD'),
('6. Projects and jobs','Projects: habit tracker; chat app; on-device ML app|Proof: published app; demo video; DSA revision'))

path('product-manager','Product Manager','Decide what to build',
('1. Basics','Role: product life cycle; agile and waterfall; Scrum and Kanban|Market: competitor study; market size'),
('2. Discovery','Users: interviews; surveys; pain points|Direction: vision; OKRs'),
('3. Planning','Scope: MVP; user stories; PRD|Priority: RICE; MoSCoW; roadmap|Design: wireframes; working with designers'),
('4. Tech sense','Systems: client and server; APIs; databases|Team: sprint planning; technical debt'),
('5. Launch and measure','Metrics: KPIs; funnels; retention; A/B testing|Go to market: launch plan; pricing; stakeholders'),
('6. Projects and jobs','Projects: product teardown; PRD for a feature; metrics plan|Proof: case study portfolio; product interviews'))

path('qa-engineer','QA Engineer','Break it before users do',
('1. Testing basics','Process: SDLC; STLC; bug life cycle|Types: functional; regression; smoke|Writing: test cases; test plan; bug reports; Jira'),
('2. Web and API','Web: HTML; DOM; DevTools|API: HTTP methods and codes; JSON; Postman|Data: SQL checks'),
('3. Programming','Language: Python, Java or JavaScript; OOP; debugging|Git: commits; branches'),
('4. Automation','Browser: Playwright, Cypress or Selenium; locators; waits|Structure: page object model; reports|API automation: scripts; Newman'),
('5. Mobile and speed','Mobile: Appium; real devices|Performance: JMeter; load tests|Pipelines: GitHub Actions; Jenkins'),
('6. Projects and jobs','Projects: test suite for a demo site; API test collection|Proof: GitHub reports; QA interviews'))

path('ux-design','UX Design','Make it easy to use',
('1. Design basics','Visual: colour; typography; spacing and grids|Principles: hierarchy; contrast; Gestalt; accessibility'),
('2. Research','Users: interviews; personas; journey maps|Market: competitor review'),
('3. Structure','Information: sitemap; card sorting; content writing|Flows: user flows; task flows'),
('4. Figma','Wireframes: paper; low fidelity; high fidelity|Prototype: interactions; auto layout|System: components; design tokens; mobile first'),
('5. Test and hand off','Testing: usability tests; heatmaps; A/B tests|Handoff: specs; basic HTML and CSS; explaining decisions'),
('6. Projects and jobs','Projects: app redesign; new flow from research|Proof: case studies; portfolio site; Behance'))

def node_key(phase: str, topic: str, sub: str) -> str:
    """Stays the same when the outline is reordered, so saved ticks are not lost."""
    return hashlib.sha1(f"{phase}/{topic}/{sub}".encode()).hexdigest()[:12]


PATHS = {slug: {"slug": slug, "name": name, "line": line, "phases": phases} for slug, name, line, phases in P}


def keys_of(slug: str) -> dict[str, str]:
    return {
        node_key(phase, topic, sub): sub
        for phase, topics in PATHS[slug]["phases"].items()
        for topic, subs in topics
        for sub in subs
    }