export type ToolProfile = {
  seoTitle?: string;
  seoDescription?: string;
  overview: string;
  bestFor: string[];
  workflow: string[];
  considerations: string[];
  sourceLabel: string;
  sourceUrl: string;
  planGuideUrl?: string;
  faq?: { question: string; answer: string }[];
};

export const toolProfiles: Record<string, ToolProfile> = {
  perplexity: {
    overview: "Perplexity is an AI answer engine designed around web research. It searches the web and presents synthesized answers with links to sources, so readers can inspect the material behind a response. Its official product information also describes deeper research workflows and access to multiple AI models; exact options can vary by plan and product updates.",
    bestFor: ["Starting research on a topic and collecting source links", "Comparing claims across multiple webpages before making a decision", "Building a first-pass summary that you can verify against original sources", "Following up on an answer to explore a narrower question"],
    workflow: ["Write a focused question and include a date range, location or audience when relevant.", "Open the cited pages rather than relying only on the generated summary.", "Check whether the source is primary, current and directly relevant to the claim.", "Ask a follow-up that tests uncertainty or requests a comparison table.", "Save useful source URLs and independently verify important facts."],
    considerations: ["AI summaries can omit context or misread a source; citations still need to be checked.", "A cited page may not support every sentence next to its citation.", "Research depth, model choices, file features and usage limits can depend on the current plan.", "Do not enter confidential data unless the provider's current privacy terms meet your requirements."],
    sourceLabel: "Perplexity official product overview",
    sourceUrl: "https://www.perplexity.ai/hub",
    faq: [
      { question: "What is Perplexity AI?", answer: "Perplexity describes itself as an AI answer engine that researches the open web and returns concise answers with citations. It can help you explore a topic, find source material and ask follow-up questions." },
      { question: "Can I use Perplexity for free?", answer: "Perplexity offers a Free plan for core search. Advanced searches, model access, file features and other capabilities have plan-specific limits that can change, so check the current official plan guide before subscribing." },
      { question: "Are Perplexity answers always accurate?", answer: "No AI answer should be treated as automatically correct. Open the cited sources, check whether they support the claim, compare important facts with primary material and look for missing context." },
      { question: "Who may find Perplexity useful?", answer: "Students, researchers, professionals and curious readers may use it to start research, collect sources and compare information. Follow school or workplace rules and verify important findings independently." }
    ],
    planGuideUrl: "https://www.perplexity.ai/help-center/en/articles/11187416-which-perplexity-subscription-plan-is-right-for-you"
  },
  chatgpt: {
    overview: "ChatGPT is a conversational AI assistant for tasks such as learning, brainstorming, writing, planning, coding and working with information. Depending on the model, plan and enabled tools, it can also search the web, analyze uploaded files or images, and help create images. Availability and usage limits can differ across accounts and change over time.",
    bestFor: ["Explaining concepts and learning through follow-up questions", "Drafting, rewriting and organizing written material", "Planning projects and turning a broad goal into steps", "Getting help with code, debugging and technical explanations", "Analyzing supported files or images when those tools are available"],
    workflow: ["State the outcome you want and who the result is for.", "Provide relevant context, constraints and a sample of the desired format.", "Ask for assumptions or uncertain points to be identified.", "Review the response, test code and verify important facts with reliable sources.", "Refine the result with specific feedback instead of accepting the first draft."],
    considerations: ["ChatGPT can produce incorrect or outdated information; verify consequential claims.", "Search, file analysis, image tools and other capabilities may depend on plan, region and settings.", "Avoid sharing sensitive information unless you understand the applicable data controls.", "Check current plan details and limits on the official website before purchasing."],
    sourceLabel: "OpenAI ChatGPT capabilities overview",
    sourceUrl: "https://help.openai.com/en/articles/9260256-chatgpt-capabilities-overview"
  },

  make: {
    seoTitle: "Make.com — Workflow Automation & AI | Anjal AI",
    overview: "Make is a visual automation platform for connecting apps, data sources and AI models into repeatable workflows. Users can build scenarios with a drag-and-drop canvas, describe an automation in natural language, or start from an AI chat and refine the result visually. It is designed for individuals and teams that want to coordinate work across connected services without writing every integration from scratch.",
    bestFor: ["Connecting business apps so information moves between them automatically", "Automating repetitive steps such as lead routing, notifications and data updates", "Building workflows that include AI models alongside ordinary app actions", "Making multi-step processes visible so teams can inspect how each run behaves"],
    workflow: ["Write down the trigger, the information that enters the workflow and the final outcome you want.", "Search Make's integration catalogue for the apps involved and confirm the actions each connector supports.", "Build a small scenario with one trigger and one action before adding branches or AI steps.", "Test normal, missing-data and failure cases; inspect each module's input and output.", "Add error handling, usage monitoring and access controls before relying on the workflow in production."],
    considerations: ["A visual builder still requires careful logic: incorrect filters or mappings can send or change the wrong data.", "Usage is measured through plan-specific credits and limits; check current pricing and quotas before scaling.", "Some apps or actions may require custom API connections, permissions or paid plans.", "Review data access, retention and security requirements before connecting business or customer information."],
    sourceLabel: "Make official platform overview",
    sourceUrl: "https://www.make.com/",
    faq: [
      { question: "What is Make.com used for?", answer: "Make is a visual automation platform that connects apps, data sources and AI services into multi-step workflows called scenarios." },
      { question: "Can Make connect AI models to business workflows?", answer: "Yes. Make supports workflows that combine AI models with app integrations, data transformations and approval steps. Available modules depend on the connected service." }
    ]
  },
  poe: {
    seoTitle: "Poe AI — Multi-Model Chatbots & Bots | Anjal AI",
    overview: "Poe is a platform for using a range of AI bots in one place. Its help centre describes bots powered by different third-party model providers, alongside image, video and audio tools and user-created bots. Poe also lets people create custom bots, including prompt-based bots and API-connected bots, so the experience can be adapted to a particular task.",
    bestFor: ["Trying different AI models through one interface", "Comparing how multiple bots respond to the same question", "Exploring specialist bots for writing, learning, research or creative tasks", "Creating and sharing a custom prompt bot or an API-backed bot"],
    workflow: ["Open the bot directory and choose a bot suited to the task rather than assuming all bots behave alike.", "Give the bot the same clear context and constraints you would provide any AI assistant.", "For comparisons, ask several bots the same question and check their answers against reliable sources.", "Review the point cost shown for a bot before using it repeatedly, especially for image or other media generation.", "If building a custom bot, define its purpose, instructions and boundaries, then test it with realistic prompts."],
    considerations: ["Bots may be powered by third-party providers, so capabilities and behavior differ between bots.", "Responses consume points; free and paid accounts have different point allowances and access.", "A custom bot's output still needs human review for accuracy, privacy and suitability.", "Check Poe's current terms and privacy information before uploading sensitive files or personal data."],
    sourceLabel: "Poe official FAQs and bot guide",
    sourceUrl: "https://help.poe.com/hc/en-us/articles/19944206309524-Poe-FAQs",
    faq: [
      { question: "Can Poe use different AI models?", answer: "Yes. Poe provides access to bots powered by multiple third-party AI providers. The available bots and their capabilities can change, so check the bot details in Poe." },
      { question: "Can I create my own Poe bot?", answer: "Poe supports prompt bots and API bots. Prompt bots use written instructions, while API bots can connect custom code to respond to messages." }
    ]
  },
  grok: {
    seoTitle: "Grok AI — xAI Assistant, Search & Creation | Anjal AI",
    overview: "Grok is a conversational AI assistant from xAI for chat, search, reasoning and content creation. Its official product information describes web and X search, voice conversations, coding assistance, file and image understanding, and image or video generation. Which capabilities and usage limits are available can depend on the account, plan, region and current product release.",
    bestFor: ["Exploring current topics with web search and X-related context", "Drafting, summarizing and brainstorming through conversational follow-ups", "Getting explanations or assistance with code", "Working with supported files, images and creative-generation features"],
    workflow: ["Choose whether the task needs current search, deeper reasoning, coding help or creative generation.", "State the goal, relevant context, date range and preferred answer format.", "For current events or factual research, open the cited sources and verify key claims independently.", "For code, test the suggested changes in a safe environment before using them.", "Review generated images, video and text for accuracy, rights and suitability before publishing."],
    considerations: ["AI responses can be wrong, incomplete or missing context; verify consequential information.", "Search results and social posts may be biased, unrepresentative or outdated.", "Image, video, voice, file and advanced reasoning features may have separate plan limits.", "Do not upload confidential material unless the provider's current privacy terms and controls meet your needs."],
    sourceLabel: "xAI official Grok overview",
    sourceUrl: "https://x.ai/grok",
    faq: [
      { question: "What can Grok help with?", answer: "xAI describes Grok as an assistant for chat, search, reasoning and creation, including writing, research, coding, voice and supported image or video tasks." },
      { question: "Does Grok provide live information?", answer: "Grok's official product page describes web and X search for current information. Always open and verify sources for important or time-sensitive claims." }
    ]
  },
  "microsoft-copilot": {
    seoTitle: "Microsoft Copilot — AI Assistant & 365 Tools | Anjal AI",
    overview: "Microsoft Copilot is an AI assistant for asking questions, drafting and rewriting content, summarizing information and working with supported Microsoft experiences. Microsoft's Copilot Chat information describes web-grounded chat and features such as voice, read-aloud, dictation and chat history. A Microsoft 365 Copilot licence adds deeper integration with apps such as Word, Excel, PowerPoint, Outlook and Teams, depending on the plan and organization setup.",
    bestFor: ["Getting help with everyday questions, explanations and brainstorming", "Rewriting text for clarity, tone or a specific audience", "Summarizing supported documents, PDFs, webpages or conversations", "Working with Microsoft 365 apps and organizational content when the right licence is available"],
    workflow: ["Sign in with the account type appropriate for personal, school or work use.", "Describe the task and specify the audience, tone, length and output format.", "When using web-grounded answers, open sources and verify important details.", "For Microsoft 365 work, confirm which apps and features are included in your organization's licence.", "Review drafts, summaries and generated files before sharing or relying on them."],
    considerations: ["Microsoft Copilot and Microsoft 365 Copilot are not identical products; features depend on account and licence.", "Work-grounded features may require an eligible Microsoft 365 plan and organizational configuration.", "AI-generated text, summaries and analysis can contain errors and should be checked.", "Follow your organization's data, privacy and AI-use policies when using a work or school account."],
    sourceLabel: "Microsoft Copilot Chat features and plans",
    sourceUrl: "https://www.microsoft.com/en/copilot/features/chat",
    faq: [
      { question: "Is Microsoft Copilot the same as Microsoft 365 Copilot?", answer: "No. Microsoft describes Copilot Chat as web-grounded AI chat, while a Microsoft 365 Copilot licence adds deeper work-context and app integrations. Exact features depend on the eligible plan." },
      { question: "Can Copilot help with Word, Excel and PowerPoint?", answer: "Microsoft lists Copilot experiences across apps such as Word, Excel, PowerPoint, Outlook and Teams for eligible Microsoft 365 Copilot users. Check your account's licence and feature availability." }
    ]
  },
  "chatiq": {
    "seoTitle": "ChatIQ — AI Customer Support Chatbot | Anjal AI",
    "overview": "ChatIQ is an AI-powered customer-support and ticketing workspace. Its official website describes a chatbot trained on company information that can answer common customer questions, draft replies, prioritize incoming support tickets and hand conversations to a human when needed. Businesses can add knowledge from website pages, PDFs or plain text and embed a branded chat widget on their site.",
    "bestFor": [
      "Answering common website support questions using company-specific information",
      "Drafting responses to incoming customer support tickets",
      "Prioritizing tickets using the context of company data",
      "Capturing leads and routing conversations to a human team",
      "Adding a branded AI chat widget to a marketing or product website"
    ],
    "workflow": [
      "Collect approved FAQs, support documents and product pages that the chatbot should use.",
      "Upload or connect the source material using the options available in the current plan.",
      "Set the bot's role, response tone, brand appearance and escalation rules.",
      "Test common questions, unclear requests and cases where a human should take over.",
      "Monitor conversations and ticket outcomes, then update the knowledge base when policies or products change."
    ],
    "considerations": [
      "A chatbot can misunderstand a question or use outdated source material; review its replies and update the knowledge base.",
      "Keep a clear human handoff for complaints, account-specific issues and questions the bot cannot answer safely.",
      "Review data retention, customer privacy and access permissions before uploading support conversations or internal documents.",
      "Current plans, message limits and feature availability should be checked on the provider's official website."
    ],
    "sourceLabel": "ChatIQ official product overview and FAQs",
    "sourceUrl": "https://www.chatiq.ai/"
  },
  "surfer-ai": {
    "seoTitle": "Surfer AI — SEO & AI Search Visibility | Anjal AI",
    "overview": "Surfer is an SEO and AI search visibility platform that combines content research, writing and optimization with monitoring for how brands appear in AI-generated answers. Its official product information describes tools such as Content Editor, Surfer AI, Content Audit, Topical Map, keyword research and AI Tracker. Teams can use it to plan content, improve existing pages and monitor visibility across supported search and AI surfaces.",
    "bestFor": [
      "Planning topic clusters and content briefs from keyword and competitor research",
      "Writing or editing articles with live SEO and AI-search optimization guidance",
      "Generating long-form article drafts with Surfer AI and then editing them",
      "Auditing existing pages to find content refresh opportunities",
      "Tracking brand mentions and citations across supported AI search experiences"
    ],
    "workflow": [
      "Choose a target topic, audience, location and language for the content task.",
      "Use keyword research or Topical Map to organize related topics and identify gaps.",
      "Create a Content Editor and decide whether to write manually or generate a draft with Surfer AI.",
      "Review the outline, source context, facts, brand voice and internal links before publishing.",
      "Use Content Audit and available visibility reports to prioritize future updates."
    ],
    "considerations": [
      "Surfer provides optimization guidance, not a guarantee of Google rankings or AI citations.",
      "Generated drafts need human editing, source verification and original expertise before publication.",
      "AI visibility features, tracked engines and usage limits depend on the current plan.",
      "Content scores are guidance signals; do not write unnaturally or add irrelevant keywords just to increase a score.",
      "Check the current provider terms, integrations and data controls before connecting a production website."
    ],
    "sourceLabel": "Surfer official product and documentation",
    "sourceUrl": "https://surfer.ai/",
    "faq": [
      {
        "question": "Is Surfer AI only an article generator?",
        "answer": "No. Surfer's current product suite also includes content optimization, keyword research, topical planning, content auditing and AI search visibility tracking."
      },
      {
        "question": "Does Surfer guarantee search rankings?",
        "answer": "No. Optimization tools can help structure and improve content, but search rankings and AI citations depend on many factors outside any one tool's control."
      }
    ]
  },
  "openrouter": {
    "overview": "OpenRouter provides a unified API for accessing models from many AI providers. Developers can use one integration to compare and call models for text, image, video, audio and other tasks. Its routing layer can select among providers for a requested model and can account for factors such as price, speed, availability and provider failures.",
    "bestFor": [
      "Building applications that need to switch between multiple model providers",
      "Comparing model availability, pricing and context limits in one catalogue",
      "Routing requests across providers with fallback behavior",
      "Prototyping model-backed products without maintaining a separate integration for every provider"
    ],
    "workflow": [
      "Choose the model or model family that fits the task and inspect its current context and modality support.",
      "Create an API key and follow the official quickstart for the integration style you use.",
      "Set model, provider and routing preferences explicitly when reliability or cost matters.",
      "Log usage and inspect returned model/provider metadata so you can understand how requests were served.",
      "Add budget controls, retries and tests for provider failures before production use."
    ],
    "considerations": [
      "Model availability, pricing and provider support can change; check the live model catalogue before estimating costs.",
      "Different providers may have different latency, rate limits, data policies and model behavior.",
      "A unified API does not remove the need to secure API keys or monitor application usage.",
      "Review the current privacy and data-retention terms for the provider route selected for each request."
    ],
    "sourceLabel": "OpenRouter official platform and routing documentation",
    "sourceUrl": "https://openrouter.ai/"
  },
  "word-spinner": {
    "overview": "Word Spinner is an AI writing assistant with tools for rewriting, humanizing, grammar checking, detecting AI-like text, summarizing, translating and drafting common content such as emails. It is aimed at people who want to revise or reshape existing text as well as create a first draft. Its own product information emphasizes keeping the writer involved in reviewing the result.",
    "bestFor": [
      "Rephrasing a draft while trying to preserve its original meaning",
      "Checking grammar and improving clarity before publication",
      "Summarizing or translating text for a different audience",
      "Creating an initial email or short-form content draft",
      "Exploring alternate wording and tone for marketing or general writing"
    ],
    "workflow": [
      "Start with your own notes or a draft that you have permission to edit.",
      "Choose a specific task such as grammar correction, rephrasing or summarization.",
      "Compare the output with the original to catch changed facts, tone or nuance.",
      "Restore citations and verify any factual statements that were altered during rewriting.",
      "Edit the final text yourself and follow the rules of your school, employer or publisher."
    ],
    "considerations": [
      "A humanizer or AI detector cannot reliably prove who wrote a text or guarantee that it will pass a detector.",
      "Paraphrasing does not remove the need to cite sources or respect copyright.",
      "Review privacy terms before pasting unpublished, confidential or personal material.",
      "Check current free and paid usage limits directly with the provider."
    ],
    "sourceLabel": "Word Spinner official product overview",
    "sourceUrl": "https://word-spinner.com/about"
  },
  "basmo": {
    "overview": "Basmo is a reading companion rather than a general-purpose chatbot. Its product information describes a place to organize books, track reading sessions and keep notes, with AI-assisted features for exploring book ideas and returning to saved passages. Readers can also use supported imports and mobile apps, although exact features can differ by platform and subscription.",
    "bestFor": [
      "Keeping a personal record of books and reading sessions",
      "Saving passages, notes and ideas from books",
      "Returning to important ideas through personal recaps",
      "Exploring a book's themes or deciding what to read next",
      "Building a regular reading habit with simple goals"
    ],
    "workflow": [
      "Add the books you are reading and set a realistic reading goal.",
      "Record sessions and save notes or passages that matter to you.",
      "Use AI-assisted exploration to ask questions about selected ideas or notes.",
      "Check any generated explanation against the original book or your saved passage.",
      "Review the provider's privacy information before sending notes or text to remote AI features."
    ],
    "considerations": [
      "Basmo does not provide a library of full ebooks or licensed audiobooks; it helps organize your reading life and notes.",
      "AI answers can be imperfect, so keep the original passage or source close by.",
      "Basic tracking and advanced AI or audio features may have different plan requirements.",
      "Availability and feature parity can differ between iOS, Android and app versions."
    ],
    "sourceLabel": "Basmo official product and FAQ",
    "sourceUrl": "https://basmo.app/faq/"
  },
  "switchboard-ai": {
    "overview": "Switchboard Canvas is a template-driven image production platform. Teams can design reusable visual templates and generate images through an API by supplying changing text, image and other values. The product is suited to repeatable creative operations such as producing branded assets in multiple sizes, rather than only generating one-off pictures from a text prompt.",
    "bestFor": [
      "Generating batches of branded graphics from reusable templates",
      "Creating multiple image sizes from one API request",
      "Producing localized visuals with translated text",
      "Connecting image production to spreadsheets, Airtable or automation services",
      "Building repeatable image workflows for agencies and content teams"
    ],
    "workflow": [
      "Create a responsive template and define the text, image and layout fields that should change.",
      "Test one output manually and confirm that text, images and dimensions render correctly.",
      "Use the API to provide replacement values and request the required sizes.",
      "Connect the workflow to approved data sources or automation tools only after testing permissions.",
      "Review every output for brand consistency, text overflow and image rights before publishing."
    ],
    "considerations": [
      "Switchboard Canvas is template-led; it is not the same as a free-form text-to-image generator.",
      "API calls, batch sizes, translation and integrations depend on the selected plan.",
      "Template design quality and source assets strongly affect the final output.",
      "Check the current API documentation, pricing and data-handling terms before production use."
    ],
    "sourceLabel": "Switchboard Canvas official image generation API",
    "sourceUrl": "https://www.switchboard.ai/canvas/image-generation-api/"
  },
  "you-com": {
    "overview": "You.com currently presents AI search and inference infrastructure for developers and organizations. Its product suite includes web search, answer, extract, research and finance research APIs, alongside an inference router for calling supported models through a unified interface. This makes the platform relevant to teams building AI applications that need fresh web information or model routing.",
    "bestFor": [
      "Adding real-time web search to an AI application",
      "Extracting content from webpages or PDF URLs",
      "Generating cited answers or multi-step research outputs",
      "Routing model requests through a unified API",
      "Building agent workflows that need web data and inference together"
    ],
    "workflow": [
      "Decide whether the application needs search results, page extraction, a cited answer, research or model inference.",
      "Read the matching API quickstart and choose the response format your application expects.",
      "Create an API key and test a small request with representative queries.",
      "Inspect citations, source freshness, latency and usage costs before scaling.",
      "Set rate limits, logging and data-retention controls for the production workflow."
    ],
    "considerations": [
      "You.com has expanded from a consumer search experience into an API and inference platform; check the current product pages for the exact service you need.",
      "Each API can have different pricing, response formats and usage limits.",
      "Search results and generated answers still require source review for high-stakes use.",
      "Review the provider's security and data-retention options before sending customer or confidential information."
    ],
    "sourceLabel": "You.com official APIs and quickstart",
    "sourceUrl": "https://you.com/docs/quickstart"
  },
  "deepseek": {
    "overview": "DeepSeek offers conversational AI and model services for users and developers. Its official materials describe chat, coding and model APIs, while recent API documentation explains built-in web search, multi-step deep-thinking search, file input and URL reading for supported models. Available models and capabilities change over time, so users should check the official app and documentation rather than rely on old model names.",
    "bestFor": [
      "Asking questions and exploring ideas in the official chat",
      "Getting help with coding and technical explanations",
      "Using supported web search and URL reading in AI conversations",
      "Building applications with DeepSeek model APIs",
      "Providing supported documents or images as context for a task"
    ],
    "workflow": [
      "Use the official DeepSeek chat or developer platform rather than a similarly named third-party service.",
      "Choose the model and interface appropriate for a consumer conversation or API integration.",
      "For research, enable supported search features and inspect the returned sources.",
      "For file-based questions, confirm that the uploaded format is supported and review extracted content.",
      "Test API behavior, costs and safety controls before deploying an application."
    ],
    "considerations": [
      "Model names, API endpoints and supported capabilities are updated; follow current official documentation.",
      "Search and generated answers can still be incomplete or inaccurate; verify important claims.",
      "API tool usage may add costs beyond standard model token charges.",
      "Do not upload sensitive files unless the provider's current privacy and security terms are appropriate."
    ],
    "sourceLabel": "DeepSeek official website and API feature guide",
    "sourceUrl": "https://www.deepseek.com/en/",
    "faq": [
      {
        "question": "Can DeepSeek search the web?",
        "answer": "DeepSeek's official API documentation describes web search and multi-step deep-thinking search for supported models when the relevant tools are enabled. Check the current chat and API documentation for availability."
      },
      {
        "question": "Can developers send files to DeepSeek?",
        "answer": "The official chatbot guide describes file input for supported formats such as PDF, Word, PowerPoint and images. Supported formats and limits should be checked in the current documentation."
      }
    ]
  },
  "prowritingaid": {
    "overview": "ProWritingAid is a writing and editing toolkit for people who want feedback on grammar, clarity, style and longer-form storytelling. Its official feature pages describe grammar and spelling checks, rephrasing, 25-plus writing reports and tools for planning, story critique and manuscript analysis. It is especially relevant to writers who want detailed editorial feedback rather than only a one-click rewrite.",
    "bestFor": [
      "Checking grammar, spelling and punctuation in a draft",
      "Reviewing readability, repetition, sentence structure and style",
      "Exploring alternate phrasings for awkward sentences",
      "Analyzing pacing, characters and structure in longer fiction",
      "Planning and refining manuscripts before publication"
    ],
    "workflow": [
      "Choose the document or chapter you want to review and keep an original copy.",
      "Run focused reports for grammar, readability, repetition or style rather than changing everything at once.",
      "Review each suggestion in context and preserve deliberate voice or terminology.",
      "Use story and manuscript feedback as editorial input, not as an automatic verdict.",
      "Proofread the final draft and check citations, names and facts independently."
    ],
    "considerations": [
      "Automated suggestions can flatten a distinctive voice or change intended meaning; accept edits selectively.",
      "Some reports, integrations and advanced features may depend on the current subscription.",
      "Check supported apps and integrations before choosing it for a particular writing workflow.",
      "Review privacy terms before uploading unpublished manuscripts or client documents."
    ],
    "sourceLabel": "ProWritingAid official features",
    "sourceUrl": "https://prowritingaid.com/features",
    "faq": [
      {
        "question": "What does ProWritingAid check?",
        "answer": "Its official feature list describes grammar, spelling, punctuation, readability, sentence structure, repetition, style and story-level feedback, with more than 25 writing reports."
      },
      {
        "question": "Is ProWritingAid only for fiction writers?",
        "answer": "No. Its tools can support many kinds of writing, although several features are specifically designed for storytellers and long-form manuscripts."
      }
    ]
  },
  "spinbot": {
    "overview": "SpinBot is an online paraphrasing and text-rewriting tool with a grammar checker. Its official pages describe rewriting sentences, paragraphs and longer text, with controls for different rewrite styles and options to leave selected words unchanged. It is designed for quick text revision, but the output still needs careful human editing.",
    "bestFor": [
      "Trying alternative wording for a sentence or paragraph",
      "Improving clarity or shortening a draft",
      "Exploring different phrasing before a manual edit",
      "Checking grammar in short pieces of text",
      "Reworking text that you own or have permission to edit"
    ],
    "workflow": [
      "Paste text that you have written or are authorized to modify.",
      "Choose a rewrite mode and specify words or names that should remain unchanged.",
      "Compare the output with the original to confirm that the meaning has not shifted.",
      "Restore citations and verify quotations, technical terms and factual claims.",
      "Edit the result manually and disclose assistance where required."
    ],
    "considerations": [
      "Paraphrasing does not make copied material original or remove the need to cite sources.",
      "Automated rewrites can introduce errors, awkward wording or changed meaning.",
      "Do not use rewriting to evade academic integrity rules or plagiarism checks.",
      "Check the current free, ad-supported and paid options and text limits on the provider's website."
    ],
    "sourceLabel": "SpinBot official paraphrasing tool",
    "sourceUrl": "https://spinbot.com/paraphrasing-tool",
    "faq": [
      {"question":"Does SpinBot guarantee that rewritten text is plagiarism-free?","answer":"No automated paraphrasing tool can guarantee originality or correct attribution. Check the source, cite material you rely on and edit the result yourself."},
      {"question":"Can SpinBot be used for academic writing?","answer":"Follow your institution's rules. It may help revise your own draft, but it should not be used to disguise copied work or bypass academic-integrity requirements."}
    ]
  },
  "udio": {
    "overview": "Udio is an AI music creation platform where users describe a song idea and generate musical clips. Its help centre explains how to write a prompt, choose a clip length, create variations, extend a track and work with custom lyrics. Supported audio-upload workflows can be used to extend, remix or stylize audio, subject to account eligibility and the provider's rights rules.",
    "bestFor": [
      "Creating early music ideas from a written description",
      "Exploring genres, moods and song concepts",
      "Generating lyric ideas or working with custom lyrics",
      "Extending or refining a generated track",
      "Experimenting with permitted audio uploads and variations"
    ],
    "workflow": [
      "Describe the intended mood, genre, theme and any musical details in a concise prompt.",
      "Generate a short draft and listen before changing several prompt elements at once.",
      "Edit lyrics and regenerate variations until the direction is clear.",
      "Use extension or audio editing features only when they are available to your account.",
      "Keep records of source material and review the current licence before sharing or monetizing a track."
    ],
    "considerations": [
      "Generated music can contain unexpected artifacts or unwanted similarities; listen carefully before release.",
      "Audio upload features may be limited to paid subscribers and require you to own or have rights to the uploaded audio.",
      "Commercial use, distribution and ownership terms can change; read the current Udio terms before publishing.",
      "Do not upload commercial recordings or other copyrighted audio unless you have permission."
    ],
    "sourceLabel": "Udio official creation and audio-upload guides",
    "sourceUrl": "https://help.udio.com/en/articles/10715838-create-your-first-song"
  },
  "subpals": {
    "overview": "SubPals is a YouTube creator resource that combines channel-growth information with free tools for making channel content easier to prepare. Its current site describes a subscribe-link generator and AI-assisted tools for video ideas, scripts, titles and descriptions, outlines, tags and thumbnail text. It also promotes creator collaborations and paid shoutout campaigns, so users should distinguish its free content utilities from its separate growth services.",
    "bestFor": [
      "Creating a YouTube subscribe link for a channel or video",
      "Generating first-draft ideas and outlines for videos",
      "Drafting titles, descriptions, tags and thumbnail text",
      "Preparing content variations for a particular audience or niche",
      "Exploring creator collaboration resources alongside content planning"
    ],
    "workflow": [
      "Use the free subscribe-link tool with your own channel handle or video URL.",
      "Describe your audience and video topic before generating ideas or a script.",
      "Edit generated titles, descriptions and tags to match the actual video.",
      "Check YouTube policies and avoid misleading metadata or engagement tactics.",
      "Evaluate any paid promotion or shoutout offer separately; review terms and do not assume a specific subscriber result."
    ],
    "considerations": [
      "SubPals is a creator-growth resource, not only an AI writing assistant; features and offers on the site may change.",
      "AI-generated scripts and metadata need human review for accuracy, originality and audience fit.",
      "The provider distinguishes creator exposure from guaranteed subscriber numbers; no growth result should be assumed.",
      "Review payment, refund, privacy and platform-policy terms before using paid services."
    ],
    "sourceLabel": "SubPals official creator tools and service information",
    "sourceUrl": "https://www.subpals.com/"
  },
  "digital-first-ai": {
    "overview": "Digital First AI has rebranded to DFIRST AI. The current product presents itself as a creative workspace for brand and marketing teams, bringing research, copy, images, video and website or campaign assets into connected workflows. Its feature pages describe multi-model orchestration, brand-voice guidance, reusable references, real-time research and tools for producing campaign variations. The current product and access model may differ from older Digital First AI listings.",
    "bestFor": [
      "Planning a product launch campaign from source material and brand assets",
      "Creating and adapting marketing copy, images and short videos",
      "Keeping campaign outputs aligned with brand references and voice",
      "Researching trends or competitor information to inform creative work",
      "Coordinating multiple creative deliverables in one workspace"
    ],
    "workflow": [
      "Open the current DFIRST website and confirm the product access available to your account.",
      "Provide a clear campaign brief, target audience, product details and approved brand assets.",
      "Use research and generation tools to develop a small set of concepts.",
      "Review text, visuals and factual claims before approving any output.",
      "Check connected apps, permissions and data controls before linking company information."
    ],
    "considerations": [
      "Digital First AI is now presented as DFIRST AI; older links or product descriptions may be outdated.",
      "The current website indicates that some workspace access is being introduced through a waitlist.",
      "Generated campaign assets and research require human review for accuracy, brand safety and rights.",
      "Review current pricing, availability, integrations and privacy terms directly with DFIRST."
    ],
    "sourceLabel": "DFIRST official product and feature overview",
    "sourceUrl": "https://dfirst.ai/"
  },
};
