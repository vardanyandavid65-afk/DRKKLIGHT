require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: process.env.POSTGRES_USER || 'admin',
  host: process.env.POSTGRES_HOST || 'localhost',
  database: process.env.POSTGRES_DB || 'diplomadb',
  password: process.env.POSTGRES_PASSWORD || 'password',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
});

const createTables = async () => {
  try {
    // pgvector extension for RAG embeddings
    await pool.query(`CREATE EXTENSION IF NOT EXISTS vector;`);

    // Users Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL
      );
    `);

    // Add Gamification Columns to users
    await pool.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS xp INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS level INT DEFAULT 1,
      ADD COLUMN IF NOT EXISTS streak_days INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_active_date DATE DEFAULT CURRENT_DATE;
    `);

    // Quizzes Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS quizzes (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        language VARCHAR(50),
        questions JSONB
      );
    `);

    // Articles Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS articles (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        content TEXT,
        category VARCHAR(100)
      );
    `);

    // Snippets Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS snippets (
        id VARCHAR(10) PRIMARY KEY,
        language VARCHAR(50) NOT NULL,
        source_code TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // User Likes Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_likes (
        user_id INT REFERENCES users(id),
        article_id INT REFERENCES articles(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, article_id)
      );
    `);

    // Challenges Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS challenges (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        starter_code TEXT,
        test_code TEXT,
        language VARCHAR(50) DEFAULT 'javascript',
        difficulty VARCHAR(20) DEFAULT 'easy',
        xp_reward INT DEFAULT 50
      );
    `);

    // User Attempts Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_attempts (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id),
        challenge_id INT REFERENCES challenges(id),
        code TEXT,
        passed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add columns to articles if they don't exist
    await pool.query(`
      ALTER TABLE articles 
      ADD COLUMN IF NOT EXISTS title VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS content TEXT,
      ADD COLUMN IF NOT EXISTS category VARCHAR(100),
      ADD COLUMN IF NOT EXISTS views INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS likes INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS time_to_read INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS title_en VARCHAR(255),
      ADD COLUMN IF NOT EXISTS title_hy VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description_en TEXT,
      ADD COLUMN IF NOT EXISTS description_hy TEXT,
      ADD COLUMN IF NOT EXISTS content_en TEXT,
      ADD COLUMN IF NOT EXISTS content_hy TEXT,
      ADD COLUMN IF NOT EXISTS category_en VARCHAR(100),
      ADD COLUMN IF NOT EXISTS category_hy VARCHAR(100),
      ADD COLUMN IF NOT EXISTS video_id VARCHAR(32);
    `);

    // Add columns to challenges
    await pool.query(`
      ALTER TABLE challenges
      ADD COLUMN IF NOT EXISTS title VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS title_en VARCHAR(255),
      ADD COLUMN IF NOT EXISTS title_hy VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description_en TEXT,
      ADD COLUMN IF NOT EXISTS description_hy TEXT;
    `);

    // Add columns to quizzes for multilingual content
    await pool.query(`
      ALTER TABLE quizzes
      ADD COLUMN IF NOT EXISTS title VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS questions JSONB,
      ADD COLUMN IF NOT EXISTS title_en VARCHAR(255),
      ADD COLUMN IF NOT EXISTS title_hy VARCHAR(255),
      ADD COLUMN IF NOT EXISTS description_en TEXT,
      ADD COLUMN IF NOT EXISTS description_hy TEXT,
      ADD COLUMN IF NOT EXISTS questions_en JSONB,
      ADD COLUMN IF NOT EXISTS questions_hy JSONB;
    `);

    // Backfill EN defaults from legacy columns
    await pool.query(`
      UPDATE articles
      SET title_en = COALESCE(title_en, title),
          description_en = COALESCE(description_en, description),
          content_en = COALESCE(content_en, content),
          category_en = COALESCE(category_en, category);
    `);

    await pool.query(`
      UPDATE challenges
      SET title_en = COALESCE(title_en, title),
          description_en = COALESCE(description_en, description);
    `);

    await pool.query(`
      UPDATE quizzes
      SET title_en = COALESCE(title_en, title),
          description_en = COALESCE(description_en, description),
          questions_en = COALESCE(questions_en, questions);
    `);

    // Article View Logs Table (for Rate Limiting)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS article_view_logs (
        id SERIAL PRIMARY KEY,
        article_id INT REFERENCES articles(id),
        ip_address VARCHAR(45),
        viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // AI Chat: conversations
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_conversations (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL DEFAULT 'New chat',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // AI Chat: messages
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_messages (
        id SERIAL PRIMARY KEY,
        conversation_id INT REFERENCES ai_conversations(id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON ai_messages(conversation_id);
    `);

    // AI RAG: embeddings store (1536 dims for text-embedding-3-small)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_embeddings (
        id SERIAL PRIMARY KEY,
        source_type VARCHAR(50) NOT NULL,
        source_id INT NOT NULL,
        chunk_index INT DEFAULT 0,
        chunk_text TEXT NOT NULL,
        embedding vector(1536) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_embeddings_source ON ai_embeddings(source_type, source_id);
    `);

    // User memories (facts the AI learns about the user across chats)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_memories (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_user_memories_user ON user_memories(user_id);
    `);

    console.log('Tables updated successfully');
  } catch (err) {
    console.error('Error creating tables:', err);
  }
};

const seedData = async () => {
  const articles = [
    {
      title: 'Introduction to JavaScript',
      description: 'Overview of what JavaScript is and what it can do in the browser and outside.',
      content:
        'JavaScript is a high-level programming language that runs in the browser and on servers. It lets pages respond to user actions, update content dynamically, and communicate with APIs. It works closely with HTML and CSS, making it the core language of interactive web applications.',
      category: 'JavaScript',
      titleHy: 'Ներածություն JavaScript-ին',
      descriptionHy: 'Ակնարկ, թե ինչ է JavaScript-ը և ինչ կարող է անել բրաուզերում ու դրանից դուրս։',
      contentHy:
        'JavaScript-ը բարձր մակարդակի ծրագրավորման լեզու է, որը գործում է բրաուզերում և սերվերների վրա։ Այն թույլ է տալիս էջերին արձագանքել օգտատիրոջ գործողություններին, դինամիկ թարմացնել բովանդակությունը և շփվել API-ների հետ։ Այն սերտորեն աշխատում է HTML-ի ու CSS-ի հետ՝ դառնալով ինտերակտիվ վեբ հավելվածների հիմնական լեզուն։',
      categoryHy: 'JavaScript',
      videoId: 'DHjqpvDnNGE',
    },
    {
      title: 'Complete HTML Basics: Structure, Semantic Tags, and Forms',
      description: 'One complete HTML guide covering page structure, semantic elements, and forms.',
      content:
        'HTML (HyperText Markup Language) defines the structure of web pages. A typical page starts with a doctype, then html, head, and body elements. Inside the body, tags like h1, p, a, and img describe the content.\n\nSemantic HTML uses meaningful tags such as header, nav, main, section, article, and footer. These tags help browsers, search engines, and assistive technologies understand page content better.\n\nHTML forms allow users to submit data. Common controls include input, textarea, select, and button. Labels should be connected to inputs for accessibility, and proper input types (email, password, number) improve validation and user experience.',
      category: 'HTML',
      titleHy: 'HTML-ի ամբողջական հիմունքներ․ կառուցվածք, սեմանտիկ պիտակներ և ձևեր',
      descriptionHy: 'HTML-ի ամբողջական ուղեցույց՝ էջի կառուցվածքի, սեմանտիկ տարրերի և ձևերի մասին։',
      contentHy:
        'HTML (HyperText Markup Language) սահմանում է վեբ էջերի կառուցվածքը։ Տիպիկ էջը սկսվում է doctype-ով, այնուհետև html, head և body տարրերով։ Բովանդակությունը նկարագրող պիտակներն են՝ h1, p, a, img։\n\nՍեմանտիկ HTML-ն օգտագործում է իմաստալից պիտակներ՝ header, nav, main, section, article, footer։ Դրանք օգնում են բրաուզերներին, որոնողական համակարգերին և օժանդակ տեխնոլոգիաներին ավելի լավ հասկանալ էջի բովանդակությունը։\n\nHTML ձևերը թույլ են տալիս օգտատերերին ուղարկել տվյալներ։ Ընդհանուր տարրերն են՝ input, textarea, select, button։ Label-ները պետք է կապված լինեն input-ների հետ՝ հասանելիության համար, իսկ ճիշտ input տիպերը (email, password, number) բարելավում են վավերացումը և օգտատիրոջ փորձը։',
      categoryHy: 'HTML',
      videoId: 'ok6CAzh0grY',
    },
    {
      title: 'CSS Fundamentals: Selectors, Box Model, and Layout',
      description: 'One complete CSS article covering selectors, the box model, and modern layout basics.',
      content:
        'CSS (Cascading Style Sheets) controls how HTML elements look. You can style text, spacing, colors, and page structure. Selectors like element, class, and id let you target the exact parts of a page.\n\nThe CSS box model explains how size and spacing work: content, padding, border, and margin. Understanding this model helps avoid layout bugs and makes spacing consistent.\n\nFor layout, modern CSS mainly uses Flexbox and Grid. Flexbox is useful for one-dimensional alignment in rows or columns, while Grid is better for two-dimensional page sections. Combining these tools with responsive units and media queries helps build interfaces that work across desktop and mobile screens.',
      category: 'CSS',
      titleHy: 'CSS-ի հիմունքներ․ ընտրիչներ, box model և դասավորություն',
      descriptionHy: 'CSS-ի ամբողջական հոդված՝ ընտրիչների, box model-ի և ժամանակակից դասավորության հիմունքների մասին։',
      contentHy:
        'CSS (Cascading Style Sheets) վերահսկում է HTML տարրերի տեսքը։ Կարող եք ձևավորել տեքստը, տարածությունը, գույները և էջի կառուցվածքը։ Ընտրիչները՝ element, class, id, թույլ են տալիս թիրախավորել էջի ճիշտ մասերը։\n\nCSS box model-ը բացատրում է, թե ինչպես են աշխատում չափսերն ու տարածությունը՝ content, padding, border, margin։ Այս մոդելի հասկանալն օգնում է խուսափել դասավորության սխալներից և ստանալ հետևողական տարածություն։\n\nԴասավորության համար ժամանակակից CSS-ը հիմնականում օգտագործում է Flexbox և Grid։ Flexbox-ը օգտակար է մեկ չափանի դասավորությունների համար, իսկ Grid-ը՝ երկչափ բաժինների։ Այս գործիքները ռեսպոնսիվ միավորների ու media queries-ի հետ միասին օգնում են ստեղծել ինտերֆեյսներ, որոնք աշխատում են և՛ desktop, և՛ mobile էկրաններին։',
      categoryHy: 'CSS',
      videoId: 'OEV8gMkCHXQ',
    },
    {
      title: 'React Basics: Components, Props, State, and Effects',
      description: 'A beginner-friendly React article covering the core building blocks used in real apps.',
      content:
        'React is a JavaScript library for building user interfaces with reusable components. Each component returns UI based on data and can be composed together to build full pages.\n\nProps let parent components pass data into child components. State stores local, changeable data inside a component, and updating state triggers a re-render so the UI stays in sync.\n\nThe `useEffect` hook is used for side effects like data fetching, subscriptions, or timers. A dependency array controls when the effect runs. Keeping components small, focused, and predictable helps React applications stay maintainable as they grow.',
      category: 'React',
      titleHy: 'React-ի հիմունքներ․ կոմպոնենտներ, props, state և effects',
      descriptionHy: 'React-ի սկսնակներին հարմար հոդված՝ իրական հավելվածներում կիրառվող հիմնական շինարարական բլոկների մասին։',
      contentHy:
        'React-ը JavaScript գրադարան է՝ վերօգտագործելի կոմպոնենտներով օգտատիրական ինտերֆեյսներ կառուցելու համար։ Յուրաքանչյուր կոմպոնենտ վերադարձնում է UI՝ տվյալների հիման վրա և կարող է միավորվել այլ կոմպոնենտների հետ՝ ամբողջական էջեր ստեղծելու համար։\n\nProps-ը թույլ է տալիս ծնող կոմպոնենտներին տվյալներ փոխանցել դուստր կոմպոնենտներին։ State-ը պահում է լոկալ, փոփոխվող տվյալները կոմպոնենտի ներսում, և state-ի թարմացումը առաջացնում է նոր ռենդերինգ, որպեսզի UI-ը մնա համաժամեցված։\n\n`useEffect` hook-ն օգտագործվում է side effects-ի համար՝ տվյալների բեռնում, subscriptions, timers։ Dependency array-ն վերահսկում է, թե երբ է effect-ը գործարկվում։ Փոքր, ֆոկուսված և կանխատեսելի կոմպոնենտները օգնում են React հավելվածները պահել հեշտ պահպանելի վիճակում։',
      categoryHy: 'React',
      videoId: 'Tn6-PIqc4UM',
    },
    {
      title: 'Vite Basics: Fast Dev Server, Build, and Project Setup',
      description: 'A practical Vite guide covering why it is fast and how to use it in daily frontend work.',
      content:
        'Vite is a modern frontend build tool focused on speed and simplicity. During development it serves source files directly with native ES modules, so startup is fast and code changes are reflected almost instantly with hot module replacement.\n\nA typical Vite project starts with a template, for example React or Vanilla JavaScript. You can run `npm create vite@latest`, install dependencies, and start the dev server with `npm run dev`. For production, `npm run build` creates optimized static assets in the `dist` folder.\n\nVite uses configuration through `vite.config.js`, where you can set aliases, plugins, and server options. It works well for beginner projects and larger apps because it keeps local development quick while still producing efficient production builds.',
      category: 'Vite',
      titleHy: 'Vite-ի հիմունքներ․ արագ dev սերվեր, build և նախագծի կարգավորում',
      descriptionHy: 'Գործնական Vite ուղեցույց՝ ինչու է այն արագ և ինչպես օգտագործել առօրյա frontend աշխատանքում։',
      contentHy:
        'Vite-ը ժամանակակից frontend build գործիք է՝ կենտրոնացած արագության և պարզության վրա։ Զարգացման ընթացքում այն անմիջապես սպասարկում է ֆայլերը native ES modules-ով, ուստի մեկնարկը արագ է, իսկ փոփոխությունները գրեթե ակնթարթորեն արտացոլվում են HMR-ի շնորհիվ։\n\nՏիպիկ Vite նախագիծը սկսվում է template-ից, օրինակ՝ React կամ Vanilla JavaScript։ Կարող եք գործարկել `npm create vite@latest`, տեղադրել dependencies-ը և սկսել dev սերվերը `npm run dev`-ով։ Արտադրության համար `npm run build` ստեղծում է օպտիմիզացված ստատիկ ֆայլեր `dist` պանակում։\n\nVite-ն կարգավորվում է `vite.config.js`-ի միջոցով, որտեղ կարող եք սահմանել aliases, plugins և server options։ Այն լավ աշխատում է ինչպես սկսնակների, այնպես էլ մեծ հավելվածների համար՝ պահելով լոկալ մշակումը արագ և միաժամանակ արտադրելով արդյունավետ production build-եր։',
      categoryHy: 'Vite',
    },
    {
      title: 'SQL Basics: SELECT, WHERE, JOIN, and Aggregation',
      description: 'A practical SQL beginner article covering core queries used in real database tasks.',
      content:
        'SQL (Structured Query Language) is used to read and manage data in relational databases such as PostgreSQL and MySQL. The most common command is SELECT, which retrieves rows and columns from a table.\n\nThe WHERE clause filters records by conditions, and ORDER BY controls sorting. LIMIT helps return only a small subset, which is useful for pagination and quick previews.\n\nAs data grows across related tables, JOIN combines rows using matching keys, such as users.id with orders.user_id. Aggregate functions like COUNT, SUM, AVG, MIN, and MAX summarize data, and GROUP BY creates reports by category, date, or user. Writing clear SQL with explicit columns and safe parameters helps avoid bugs and improves performance.',
      category: 'SQL',
      titleHy: 'SQL-ի հիմունքներ․ SELECT, WHERE, JOIN և ագրեգացիա',
      descriptionHy: 'Գործնական SQL հոդված սկսնակների համար՝ իրական տվյալների բազայի առաջադրանքներում օգտագործվող հիմնական հարցումների մասին։',
      contentHy:
        'SQL (Structured Query Language) օգտագործվում է ռելացիոն տվյալների բազաներում՝ PostgreSQL, MySQL, տվյալներ կարդալու և կառավարելու համար։ Ամենատարածված հրամանը SELECT-ն է, որը վերցնում է տողերն ու սյունակները աղյուսակից։\n\nWHERE կետը զտում է գրառումները ըստ պայմանների, իսկ ORDER BY-ն վերահսկում է դասավորությունը։ LIMIT-ը օգնում է վերադարձնել միայն փոքր ենթաբազմություն, որն օգտակար է pagination-ի և արագ դիտումների համար։\n\nԵրբ տվյալները աճում են կապված աղյուսակներում, JOIN-ը միավորում է տողերը՝ օգտագործելով համընկնող բանալիներ, օրինակ users.id-ը orders.user_id-ի հետ։ Ագրեգատ ֆունկցիաները՝ COUNT, SUM, AVG, MIN, MAX, ամփոփում են տվյալները, իսկ GROUP BY-ն ստեղծում է զեկույցներ ըստ կատեգորիայի, ամսաթվի կամ օգտատիրոջ։ Հստակ SQL-ի գրելը՝ բացահայտ սյունակներով և անվտանգ պարամետրերով, օգնում է խուսափել սխալներից և բարելավել արտադրողականությունը։',
      categoryHy: 'SQL',
    },
    {
      title: 'Python Basics: Syntax, Data Types, and Control Flow',
      description: 'A beginner-friendly Python article covering the fundamentals used in real programs.',
      content:
        'Python is a readable, high-level programming language used in web development, automation, data science, and scripting. Its clean syntax makes it a strong choice for beginners and professionals alike.\n\nCore Python data types include strings, integers, floats, booleans, lists, tuples, dictionaries, and sets. Understanding when to use each one helps you write clearer and safer code.\n\nControl flow in Python is based on indentation and uses constructs like if/elif/else, for loops, and while loops. Functions allow you to organize logic into reusable units, and modules let you split code across files for better maintainability.',
      category: 'Python',
      titleHy: 'Python-ի հիմունքներ․ շարահյուսություն, տվյալների տիպեր և կառավարման հոսք',
      descriptionHy: 'Python-ի սկսնակներին հարմար հոդված՝ իրական ծրագրերում կիրառվող հիմունքների մասին։',
      contentHy:
        'Python-ը ընթեռնելի, բարձր մակարդակի ծրագրավորման լեզու է, որն օգտագործվում է վեբ մշակման, ավտոմատացման, տվյալների գիտության և սցենարների մեջ։ Իր մաքուր շարահյուսությունն այն դարձնում է հզոր ընտրություն ինչպես սկսնակների, այնպես էլ պրոֆեսիոնալների համար։\n\nPython-ի հիմնական տվյալների տիպերն են՝ strings, integers, floats, booleans, lists, tuples, dictionaries, sets։ Հասկանալը, թե երբ օգտագործել յուրաքանչյուրը, օգնում է գրել ավելի հստակ ու անվտանգ կոդ։\n\nPython-ում կառավարման հոսքը հիմնված է indentation-ի վրա և օգտագործում է if/elif/else, for loops, while loops։ Ֆունկցիաները թույլ են տալիս կազմակերպել տրամաբանությունը վերօգտագործելի միավորներով, իսկ modules-ը թույլ է տալիս կոդը բաժանել ֆայլերի միջև՝ ավելի լավ պահպանելիության համար։',
      categoryHy: 'Python',
    },
    {
      title: 'C++ Basics: Syntax, Types, and Object-Oriented Programming',
      description: 'A beginner-friendly C++ article covering core syntax, memory basics, and OOP concepts.',
      content:
        'C++ is a powerful general-purpose programming language used in systems programming, game development, embedded software, and performance-critical applications. It builds on C and adds object-oriented and generic programming features.\n\nCore C++ syntax includes variables, functions, conditionals, loops, and strong static typing. Common types include int, double, char, bool, and std::string. The standard library also provides containers like std::vector and std::map for managing data safely.\n\nC++ uses manual and automatic memory management concepts. Stack allocation is automatic, while dynamic allocation with new/delete requires care. Modern C++ encourages RAII and smart pointers (such as std::unique_ptr) to avoid memory leaks.\n\nObject-oriented programming in C++ is based on classes, objects, encapsulation, inheritance, and polymorphism. Keeping classes small, clear, and focused helps produce maintainable code as projects grow.',
      category: 'C++',
      titleHy: 'C++-ի հիմունքներ․ շարահյուսություն, տիպեր և օբյեկտ-կողմնորոշված ծրագրավորում',
      descriptionHy: 'C++-ի սկսնակներին հարմար հոդված՝ հիմնական շարահյուսության, հիշողության հիմունքների և ՕԿԾ հասկացությունների մասին։',
      contentHy:
        'C++-ը հզոր, ընդհանուր նշանակության ծրագրավորման լեզու է, որն օգտագործվում է համակարգային ծրագրավորման, խաղային մշակման, embedded ծրագրերի և արտադրողականության համար կարևոր հավելվածների մեջ։ Այն կառուցված է C-ի վրա և ավելացնում է օբյեկտ-կողմնորոշված ու generic ծրագրավորման հատկություններ։\n\nC++-ի հիմնական շարահյուսությունը ներառում է փոփոխականներ, ֆունկցիաներ, պայմաններ, օղակներ և ուժեղ ստատիկ տիպավորում։ Ընդհանուր տիպերն են՝ int, double, char, bool, std::string։ Ստանդարտ գրադարանը տրամադրում է նաև contaիներներ՝ std::vector, std::map, տվյալների անվտանգ կառավարման համար։\n\nC++-ն օգտագործում է ձեռքով և ավտոմատ հիշողության կառավարման հասկացություններ։ Stack allocation-ն ավտոմատ է, իսկ new/delete-ով դինամիկ allocation-ը պահանջում է զգուշություն։ Ժամանակակից C++-ը խրախուսում է RAII-ն և smart pointers-ը (օրինակ՝ std::unique_ptr)՝ հիշողության արտահոսքերից խուսափելու համար։\n\nՕբյեկտ-կողմնորոշված ծրագրավորումը C++-ում հիմնված է classes, objects, encapsulation, inheritance և polymorphism հասկացությունների վրա։ Փոքր, հստակ և ֆոկուսված classes-ը օգնում է կոդը մնալ հեշտ պահպանելի։',
      categoryHy: 'C++',
    },
    {
      title: 'C# Basics: Syntax, OOP, and .NET Essentials',
      description: 'A beginner-friendly C# article covering syntax, object-oriented programming, and core .NET concepts.',
      content:
        'C# is a modern, strongly typed programming language developed by Microsoft. It is widely used for web backends, desktop software, cloud services, and game development with Unity.\n\nCore C# syntax includes variables, methods, conditionals, loops, and classes. Common data types include int, double, bool, string, and collections such as List<T> and Dictionary<TKey, TValue>. Strong typing and compiler checks help catch many errors early.\n\nObject-oriented programming in C# uses classes, objects, encapsulation, inheritance, and polymorphism. Interfaces are commonly used to define contracts between components and improve code maintainability.\n\nC# runs on the .NET platform, which provides a large standard library and tools for building APIs, background services, and applications. For beginners, writing small, focused methods and using clear class responsibilities is the best path to clean and scalable code.',
      category: 'C#',
      titleHy: 'C#-ի հիմունքներ․ շարահյուսություն, ՕԿԾ և .NET-ի հիմնական գիտելիքներ',
      descriptionHy: 'C#-ի սկսնակներին հարմար հոդված՝ շարահյուսության, օբյեկտ-կողմնորոշված ծրագրավորման և .NET-ի հիմնական հասկացությունների մասին։',
      contentHy:
        'C#-ը Microsoft-ի կողմից մշակված ժամանակակից, ուժեղ տիպավորված ծրագրավորման լեզու է։ Այն լայնորեն օգտագործվում է վեբ backend-ների, desktop ծրագրերի, ամպային ծառայությունների և Unity-ով խաղային մշակման համար։\n\nC#-ի հիմնական շարահյուսությունը ներառում է փոփոխականներ, methods, պայմաններ, օղակներ և classes։ Ընդհանուր տվյալների տիպերն են՝ int, double, bool, string, ինչպես նաև հավաքածուներ՝ List<T>, Dictionary<TKey, TValue>։ Ուժեղ տիպավորումն ու կոմպիլյատորի ստուգումները օգնում են վաղ փուլում բռնել սխալները։\n\nC#-ում օբյեկտ-կողմնորոշված ծրագրավորումն օգտագործում է classes, objects, encapsulation, inheritance, polymorphism։ Interfaces-ը հաճախ օգտագործվում է կոմպոնենտների միջև պայմանագրեր սահմանելու և կոդի պահպանելիությունը բարելավելու համար։\n\nC#-ը գործարկվում է .NET պլատֆորմի վրա, որը տրամադրում է մեծ ստանդարտ գրադարան և գործիքներ API-ներ, background services և հավելվածներ կառուցելու համար։ Սկսնակների համար փոքր, ֆոկուսված methods-ը և classes-ի հստակ պատասխանատվությունները լավագույն ճանապարհն են դեպի մաքուր ու մասշտաբվող կոդ։',
      categoryHy: 'C#',
    },
    {
      title: 'Algorithms Basics: Complexity, Searching, and Sorting',
      description: 'A beginner-friendly algorithms article covering big-O, search methods, and common sorting patterns.',
      content:
        'Algorithms are step-by-step procedures used to solve problems. A good algorithm is correct, efficient, and easy to reason about. In practical applications, choosing the right algorithm can significantly improve performance.\n\nTime complexity describes how running time grows as input size increases. Big-O notation is commonly used to compare approaches, such as O(1), O(log n), O(n), and O(n^2). Space complexity measures additional memory usage.\n\nFor searching, linear search scans each element and is simple but slower on large data. Binary search is much faster on sorted arrays, reducing work by half each step. For sorting, common methods include bubble sort, insertion sort, merge sort, and quicksort, each with different tradeoffs in speed and implementation complexity.\n\nWhen solving problems, start by defining input and output clearly, handle edge cases, and test with small examples first. Then optimize only when needed, using complexity analysis to justify improvements.',
      category: 'Algorithms',
      titleHy: 'Ալգորիթմների հիմունքներ․ բարդություն, որոնում և դասավորություն',
      descriptionHy: 'Ալգորիթմների սկսնակներին հարմար հոդված՝ big-O-ի, որոնման մեթոդների և դասավորության ընդհանուր օրինաչափությունների մասին։',
      contentHy:
        'Ալգորիթմները քայլ առ քայլ ընթացակարգեր են, որոնք օգտագործվում են խնդիրներ լուծելու համար։ Լավ ալգորիթմը ճիշտ է, արդյունավետ և հեշտ ընկալելի։ Գործնական հավելվածներում ճիշտ ալգորիթմի ընտրությունը կարող է զգալիորեն բարելավել արտադրողականությունը։\n\nԺամանակային բարդությունը նկարագրում է, թե ինչպես է գործարկման ժամանակը աճում մուտքի չափի հետ։ Big-O նշումը սովորաբար օգտագործվում է մոտեցումները համեմատելու համար, օրինակ՝ O(1), O(log n), O(n), O(n^2)։ Տարածության բարդությունը չափում է լրացուցիչ հիշողության օգտագործումը։\n\nՈրոնման համար գծային որոնումը սկանավորում է յուրաքանչյուր տարրը, պարզ է, բայց դանդաղ է մեծ տվյալների դեպքում։ Բինար որոնումը շատ ավելի արագ է դասավորված զանգվածների վրա՝ յուրաքանչյուր քայլում աշխատանքը կիսելով։ Դասավորության համար ընդհանուր մեթոդներից են bubble sort, insertion sort, merge sort և quicksort, որոնք ունեն տարբեր փոխզիջումներ արագության և իրականացման բարդության առումով։\n\nԽնդիրներ լուծելիս սկսեք մուտքի ու ելքի հստակ սահմանումից, մշակեք edge cases, փորձարկեք փոքր օրինակներով։ Այնուհետև օպտիմիզացրեք միայն անհրաժեշտության դեպքում՝ բարդության վերլուծությամբ արդարացնելով բարելավումները։',
      categoryHy: 'Ալգորիթմներ',
    },
  ];

  const htmlQuizQuestions = [
    {
      id: 1,
      text: 'Which tag defines the largest heading in HTML?',
      options: ['<h1>', '<heading>', '<head>', '<title>'],
      correctAnswer: '<h1>',
      explanation: 'The <h1> tag is the highest-level heading element.',
    },
    {
      id: 2,
      text: 'Which HTML element is used to create a hyperlink?',
      options: ['<link>', '<a>', '<href>', '<url>'],
      correctAnswer: '<a>',
      explanation: 'The anchor tag <a> is used to create links.',
    },
    {
      id: 3,
      text: 'Which element is semantic for the main content of a page?',
      options: ['<div>', '<main>', '<section>', '<body>'],
      correctAnswer: '<main>',
      explanation: '<main> is the semantic tag for the primary page content.',
    },
    {
      id: 4,
      text: 'Which tag is used to insert an image?',
      options: ['<img>', '<image>', '<pic>', '<src>'],
      correctAnswer: '<img>',
      explanation: 'The <img> element embeds images in HTML.',
    },
    {
      id: 5,
      text: 'Where should metadata like charset and title be placed?',
      options: ['<body>', '<footer>', '<head>', '<main>'],
      correctAnswer: '<head>',
      explanation: 'Metadata belongs inside the <head> section.',
    },
    {
      id: 6,
      text: 'Which attribute provides alternative text for images?',
      options: ['title', 'alt', 'href', 'name'],
      correctAnswer: 'alt',
      explanation: 'The alt attribute improves accessibility and fallback text.',
    },
    {
      id: 7,
      text: 'Which element creates a numbered list?',
      options: ['<ul>', '<li>', '<ol>', '<dl>'],
      correctAnswer: '<ol>',
      explanation: '<ol> defines an ordered (numbered) list.',
    },
    {
      id: 8,
      text: 'Which element is used for user input in a form?',
      options: ['<formfield>', '<input>', '<data>', '<entry>'],
      correctAnswer: '<input>',
      explanation: '<input> is the standard form control element.',
    },
    {
      id: 9,
      text: 'Which semantic element usually wraps top navigation links?',
      options: ['<aside>', '<nav>', '<section>', '<article>'],
      correctAnswer: '<nav>',
      explanation: '<nav> is intended for navigation links.',
    },
    {
      id: 10,
      text: 'Which declaration tells the browser to use HTML5?',
      options: ['<!DOCTYPE html>', '<!HTML5>', '<doctype html5>', '<meta html5>'],
      correctAnswer: '<!DOCTYPE html>',
      explanation: 'The HTML5 doctype is <!DOCTYPE html>.',
    },
  ];
  const cssQuizQuestions = [
    {
      id: 1,
      text: 'What does CSS stand for?',
      options: ['Cascading Style Sheets', 'Computer Style Syntax', 'Creative Styling System', 'Colorful Style Sheets'],
      correctAnswer: 'Cascading Style Sheets',
      explanation: 'CSS stands for Cascading Style Sheets.',
    },
    {
      id: 2,
      text: 'Which selector targets an element with class="card"?',
      options: ['#card', '.card', 'card', '*card'],
      correctAnswer: '.card',
      explanation: 'A dot (.) selector targets classes.',
    },
    {
      id: 3,
      text: 'Which selector targets an element with id="main"?',
      options: ['.main', 'main', '#main', '*main'],
      correctAnswer: '#main',
      explanation: 'A hash (#) selector targets ids.',
    },
    {
      id: 4,
      text: 'Which box model layer is outside the border?',
      options: ['Padding', 'Content', 'Margin', 'Outline'],
      correctAnswer: 'Margin',
      explanation: 'Margin is the outermost spacing outside the border.',
    },
    {
      id: 5,
      text: 'What property changes text color?',
      options: ['font-color', 'text-style', 'color', 'foreground'],
      correctAnswer: 'color',
      explanation: 'The color property sets text color.',
    },
    {
      id: 6,
      text: 'Which display mode is commonly used for one-dimensional layout?',
      options: ['grid', 'flex', 'inline-block', 'table'],
      correctAnswer: 'flex',
      explanation: 'Flexbox is optimized for one-dimensional layouts.',
    },
    {
      id: 7,
      text: 'Which layout system is best for two-dimensional rows and columns?',
      options: ['float', 'position', 'grid', 'flex'],
      correctAnswer: 'grid',
      explanation: 'CSS Grid is designed for two-dimensional layout control.',
    },
    {
      id: 8,
      text: 'Which property adds space inside an element border?',
      options: ['margin', 'padding', 'spacing', 'gap'],
      correctAnswer: 'padding',
      explanation: 'Padding is the internal space between content and border.',
    },
    {
      id: 9,
      text: 'Which unit is relative to the root font size?',
      options: ['px', 'em', 'rem', '%'],
      correctAnswer: 'rem',
      explanation: 'rem units are based on the root element font size.',
    },
    {
      id: 10,
      text: 'What is commonly used to apply different styles on smaller screens?',
      options: ['keyframes', 'media queries', 'variables', 'calc()'],
      correctAnswer: 'media queries',
      explanation: 'Media queries allow responsive styling by screen size or conditions.',
    },
  ];
  const jsQuizQuestions = [
    {
      id: 1,
      text: 'What is JavaScript primarily used for in web pages?',
      options: ['Creating database tables', 'Adding interactivity', 'Compiling CSS', 'Managing DNS records'],
      correctAnswer: 'Adding interactivity',
      explanation: 'JavaScript makes web pages interactive and dynamic.',
    },
    {
      id: 2,
      text: 'Which keyword declares a block-scoped variable?',
      options: ['var', 'const', 'let', 'define'],
      correctAnswer: 'let',
      explanation: '`let` creates a block-scoped variable.',
    },
    {
      id: 3,
      text: 'Which method prints output to the browser console?',
      options: ['print()', 'console.log()', 'echo()', 'log.console()'],
      correctAnswer: 'console.log()',
      explanation: '`console.log()` is the standard way to log to the console.',
    },
    {
      id: 4,
      text: 'What does API stand for?',
      options: ['Advanced Program Interface', 'Application Programming Interface', 'Applied Protocol Integration', 'Application Process Instance'],
      correctAnswer: 'Application Programming Interface',
      explanation: 'API stands for Application Programming Interface.',
    },
    {
      id: 5,
      text: 'Which value type is NOT primitive in JavaScript?',
      options: ['string', 'number', 'object', 'boolean'],
      correctAnswer: 'object',
      explanation: 'Objects are reference types, not primitive values.',
    },
    {
      id: 6,
      text: 'Which operator checks both value and type equality?',
      options: ['==', '!=', '===', '='],
      correctAnswer: '===',
      explanation: '`===` compares both type and value.',
    },
    {
      id: 7,
      text: 'What will `typeof null` return?',
      options: ['null', 'object', 'undefined', 'boolean'],
      correctAnswer: 'object',
      explanation: 'Due to a historical quirk, `typeof null` returns "object".',
    },
    {
      id: 8,
      text: 'Which function converts JSON text into a JavaScript object?',
      options: ['JSON.stringify()', 'JSON.parse()', 'JSON.object()', 'JSON.decode()'],
      correctAnswer: 'JSON.parse()',
      explanation: '`JSON.parse()` turns JSON text into a JavaScript value.',
    },
    {
      id: 9,
      text: 'Which array method creates a new array by transforming each element?',
      options: ['forEach', 'filter', 'map', 'reduceRight'],
      correctAnswer: 'map',
      explanation: '`map` returns a new array with transformed elements.',
    },
    {
      id: 10,
      text: 'Where can JavaScript run besides the browser?',
      options: ['Only in CSS preprocessors', 'Only in SQL servers', 'On servers like Node.js', 'Only in HTML editors'],
      correctAnswer: 'On servers like Node.js',
      explanation: 'JavaScript can run on servers using runtimes such as Node.js.',
    },
  ];
  const reactQuizQuestions = [
    {
      id: 1,
      text: 'What is React mainly used for?',
      options: ['Database management', 'Building user interfaces', 'Server configuration', 'Styling with CSS only'],
      correctAnswer: 'Building user interfaces',
      explanation: 'React is primarily used to build interactive user interfaces.',
    },
    {
      id: 2,
      text: 'What is a React component?',
      options: ['A database table', 'A reusable piece of UI', 'A CSS framework', 'A browser extension'],
      correctAnswer: 'A reusable piece of UI',
      explanation: 'Components are reusable building blocks for UI in React.',
    },
    {
      id: 3,
      text: 'How do you pass data from a parent component to a child component?',
      options: ['Using state', 'Using props', 'Using Redux only', 'Using localStorage'],
      correctAnswer: 'Using props',
      explanation: 'Props are used to pass data from parent components to child components.',
    },
    {
      id: 4,
      text: 'Which hook is commonly used to manage local component state?',
      options: ['useEffect', 'useMemo', 'useState', 'useContext'],
      correctAnswer: 'useState',
      explanation: 'useState provides local state and a setter function in function components.',
    },
    {
      id: 5,
      text: 'What happens when state changes in a React component?',
      options: ['The page always fully reloads', 'The component re-renders', 'The app crashes', 'Nothing happens'],
      correctAnswer: 'The component re-renders',
      explanation: 'State updates trigger a re-render so UI reflects the latest data.',
    },
    {
      id: 6,
      text: 'Which hook is used for side effects like fetching data?',
      options: ['useRef', 'useState', 'useEffect', 'useReducer'],
      correctAnswer: 'useEffect',
      explanation: 'useEffect is intended for side effects such as data fetching and subscriptions.',
    },
    {
      id: 7,
      text: 'In a list rendered with `.map()`, what should each item include?',
      options: ['A unique `key` prop', 'An inline style', 'A class named item', 'A separate file'],
      correctAnswer: 'A unique `key` prop',
      explanation: 'React uses keys to efficiently track and update list items.',
    },
    {
      id: 8,
      text: 'What does JSX allow you to do?',
      options: ['Write SQL inside JavaScript', 'Write HTML-like syntax in JavaScript', 'Run backend code in CSS', 'Replace JavaScript entirely'],
      correctAnswer: 'Write HTML-like syntax in JavaScript',
      explanation: 'JSX is a syntax extension that lets you write UI markup in JavaScript files.',
    },
    {
      id: 9,
      text: 'How should component props be treated inside a child component?',
      options: ['As mutable values', 'As read-only values', 'As async functions only', 'As global variables'],
      correctAnswer: 'As read-only values',
      explanation: 'Props are read-only; children should not mutate them directly.',
    },
    {
      id: 10,
      text: 'Which statement best describes React rendering?',
      options: ['React updates only changed parts of the UI', 'React redraws the full browser window', 'React edits CSS files directly', 'React compiles SQL queries'],
      correctAnswer: 'React updates only changed parts of the UI',
      explanation: 'React compares UI trees and updates only necessary parts efficiently.',
    },
  ];
  const viteQuizQuestions = [
    {
      id: 1,
      text: 'What is Vite mainly known for in development?',
      options: ['Fast startup and HMR', 'Built-in database ORM', 'Server-side rendering only', 'Replacing JavaScript'],
      correctAnswer: 'Fast startup and HMR',
      explanation: 'Vite is best known for very fast dev startup and hot module replacement.',
    },
    {
      id: 2,
      text: 'Which command is commonly used to create a new Vite project?',
      options: ['npm create vite@latest', 'npm init vite-app', 'vite create app', 'npx react-create'],
      correctAnswer: 'npm create vite@latest',
      explanation: '`npm create vite@latest` scaffolds a new Vite project.',
    },
    {
      id: 3,
      text: 'What command starts the Vite development server?',
      options: ['npm run dev', 'npm run start', 'vite build', 'npm run serve'],
      correctAnswer: 'npm run dev',
      explanation: 'In a typical Vite project, `npm run dev` starts the local dev server.',
    },
    {
      id: 4,
      text: 'Where is Vite configuration commonly defined?',
      options: ['vite.config.js', 'webpack.config.js', 'package.vite.json', 'config/vite.tsx'],
      correctAnswer: 'vite.config.js',
      explanation: 'Vite settings are usually placed in `vite.config.js` (or .ts).',
    },
    {
      id: 5,
      text: 'What folder usually contains production build output in Vite?',
      options: ['dist', 'build', 'public', 'output'],
      correctAnswer: 'dist',
      explanation: 'By default, Vite writes production assets to the `dist` directory.',
    },
    {
      id: 6,
      text: 'Vite development mode serves files primarily using what browser feature?',
      options: ['Native ES modules', 'IFrames', 'WebSockets only', 'Service workers only'],
      correctAnswer: 'Native ES modules',
      explanation: 'Vite leverages native ESM in browsers for fast development.',
    },
    {
      id: 7,
      text: 'What does HMR stand for?',
      options: ['Hot Module Replacement', 'High Memory Rendering', 'Hyper Markup Reload', 'Host Module Router'],
      correctAnswer: 'Hot Module Replacement',
      explanation: 'HMR updates changed modules without reloading the entire page.',
    },
    {
      id: 8,
      text: 'Which command creates an optimized production bundle with Vite?',
      options: ['npm run build', 'npm run prod', 'vite dev', 'npm run optimize'],
      correctAnswer: 'npm run build',
      explanation: '`npm run build` runs Vite production build.',
    },
    {
      id: 9,
      text: 'Which tool does Vite use by default for production bundling?',
      options: ['Rollup', 'Gulp', 'Babel CLI', 'Parcel v1'],
      correctAnswer: 'Rollup',
      explanation: 'Vite uses Rollup for production builds by default.',
    },
    {
      id: 10,
      text: 'Which directory in a Vite app typically holds static assets served as-is?',
      options: ['public', 'src', 'dist', 'node_modules'],
      correctAnswer: 'public',
      explanation: 'Files in `public` are copied and served as static assets.',
    },
  ];
  const pythonQuizQuestions = [
    {
      id: 1,
      text: 'What is the correct way to print text in Python?',
      options: ['echo("Hi")', 'print("Hi")', 'console.log("Hi")', 'printf("Hi")'],
      correctAnswer: 'print("Hi")',
      explanation: 'Python uses the print() function for console output.',
    },
    {
      id: 2,
      text: 'Which symbol starts a comment in Python?',
      options: ['//', '<!--', '#', '/*'],
      correctAnswer: '#',
      explanation: 'Single-line comments in Python start with #.',
    },
    {
      id: 3,
      text: 'Which data type represents True/False values?',
      options: ['int', 'str', 'bool', 'list'],
      correctAnswer: 'bool',
      explanation: 'The bool type stores True and False values.',
    },
    {
      id: 4,
      text: 'Which of these creates a list in Python?',
      options: ['(1, 2, 3)', '{1, 2, 3}', '[1, 2, 3]', '<1, 2, 3>'],
      correctAnswer: '[1, 2, 3]',
      explanation: 'Lists use square brackets.',
    },
    {
      id: 5,
      text: 'What is the correct keyword to define a function?',
      options: ['function', 'fn', 'def', 'lambda'],
      correctAnswer: 'def',
      explanation: 'Functions are defined with the def keyword.',
    },
    {
      id: 6,
      text: 'Which statement is used for conditional branching?',
      options: ['switch', 'if', 'case', 'when'],
      correctAnswer: 'if',
      explanation: 'Python uses if/elif/else for conditionals.',
    },
    {
      id: 7,
      text: 'What is the result type of 7 / 2 in Python 3?',
      options: ['int', 'float', 'str', 'bool'],
      correctAnswer: 'float',
      explanation: 'The / operator returns a float in Python 3.',
    },
    {
      id: 8,
      text: 'Which loop iterates over items in a sequence?',
      options: ['repeat', 'loop', 'for', 'iterate'],
      correctAnswer: 'for',
      explanation: 'The for loop is used to iterate through sequences.',
    },
    {
      id: 9,
      text: 'How do you access a value by key in a dictionary named d?',
      options: ['d.key', 'd(key)', 'd[key]', 'key[d]'],
      correctAnswer: 'd[key]',
      explanation: 'Dictionary values are accessed using square brackets and a key.',
    },
    {
      id: 10,
      text: 'Which keyword is used to import a module?',
      options: ['require', 'using', 'include', 'import'],
      correctAnswer: 'import',
      explanation: 'Modules are loaded using the import keyword.',
    },
  ];
  const cppQuizQuestions = [
    {
      id: 1,
      text: 'What file extension is most commonly used for C++ source files?',
      options: ['.py', '.cpp', '.js', '.sql'],
      correctAnswer: '.cpp',
      explanation: '.cpp is a common extension for C++ source files.',
    },
    {
      id: 2,
      text: 'Which operator is commonly used to print output to the console in C++?',
      options: ['<<', '=>', '->', '??'],
      correctAnswer: '<<',
      explanation: 'C++ uses stream insertion with std::cout and << for output.',
    },
    {
      id: 3,
      text: 'Which header is commonly included for input/output streams?',
      options: ['<stdio.h>', '<iostream>', '<vector.h>', '<io>'],
      correctAnswer: '<iostream>',
      explanation: '<iostream> provides std::cout and std::cin.',
    },
    {
      id: 4,
      text: 'Which keyword defines a class in C++?',
      options: ['object', 'class', 'structural', 'type'],
      correctAnswer: 'class',
      explanation: 'The class keyword defines a class type.',
    },
    {
      id: 5,
      text: 'What is RAII mainly used for in C++?',
      options: ['Runtime animation', 'Resource management', 'Async networking', 'Binary serialization'],
      correctAnswer: 'Resource management',
      explanation: 'RAII ties resource lifetime to object lifetime for safer cleanup.',
    },
    {
      id: 6,
      text: 'Which container is a dynamic array in the C++ standard library?',
      options: ['std::map', 'std::vector', 'std::queue', 'std::set'],
      correctAnswer: 'std::vector',
      explanation: 'std::vector stores elements in a contiguous dynamic array.',
    },
    {
      id: 7,
      text: 'Which smart pointer has exclusive ownership of an object?',
      options: ['std::shared_ptr', 'std::weak_ptr', 'std::unique_ptr', 'std::raw_ptr'],
      correctAnswer: 'std::unique_ptr',
      explanation: 'std::unique_ptr owns one object with exclusive ownership semantics.',
    },
    {
      id: 8,
      text: 'Which access specifier allows members to be used only inside the class?',
      options: ['public', 'protected', 'private', 'internal'],
      correctAnswer: 'private',
      explanation: 'private members are only accessible within the class itself.',
    },
    {
      id: 9,
      text: 'Which feature allows one function name to have different parameter lists?',
      options: ['Encapsulation', 'Overloading', 'Inheritance', 'Template specialization'],
      correctAnswer: 'Overloading',
      explanation: 'Function overloading supports same name with different parameters.',
    },
    {
      id: 10,
      text: 'Which statement allocates memory dynamically in C++?',
      options: ['malloc', 'alloc', 'new', 'reserve'],
      correctAnswer: 'new',
      explanation: 'new allocates memory dynamically and returns a pointer.',
    },
  ];
  const csharpQuizQuestions = [
    {
      id: 1,
      text: 'What platform does C# primarily run on?',
      options: ['JVM', '.NET', 'Node.js runtime', 'Python VM'],
      correctAnswer: '.NET',
      explanation: 'C# applications primarily run on the .NET platform.',
    },
    {
      id: 2,
      text: 'Which keyword is used to define a class in C#?',
      options: ['type', 'class', 'object', 'struct'],
      correctAnswer: 'class',
      explanation: 'The class keyword is used to define classes.',
    },
    {
      id: 3,
      text: 'Which method is commonly used as the program entry point in console apps?',
      options: ['Start()', 'Run()', 'Main()', 'Execute()'],
      correctAnswer: 'Main()',
      explanation: 'Main() is the standard entry point in C# console applications.',
    },
    {
      id: 4,
      text: 'Which type in C# represents text?',
      options: ['char[]', 'string', 'text', 'varchar'],
      correctAnswer: 'string',
      explanation: 'string is the built-in reference type for text data in C#.',
    },
    {
      id: 5,
      text: 'What does OOP stand for?',
      options: ['Object-Oriented Programming', 'Operator Optimization Process', 'Ordered Output Parsing', 'Open Object Platform'],
      correctAnswer: 'Object-Oriented Programming',
      explanation: 'OOP stands for Object-Oriented Programming.',
    },
    {
      id: 6,
      text: 'Which access modifier allows members to be used only inside the same class?',
      options: ['public', 'protected', 'private', 'internal'],
      correctAnswer: 'private',
      explanation: 'private members are accessible only within the declaring class.',
    },
    {
      id: 7,
      text: 'Which symbol is commonly used for generic type parameters in C# examples?',
      options: ['<T>', '[T]', '(T)', '{T}'],
      correctAnswer: '<T>',
      explanation: 'Generic types are commonly declared with angle brackets such as List<T>.',
    },
    {
      id: 8,
      text: 'Which C# feature defines a contract that classes can implement?',
      options: ['namespace', 'interface', 'attribute', 'delegate'],
      correctAnswer: 'interface',
      explanation: 'Interfaces define contracts that implementing classes must satisfy.',
    },
    {
      id: 9,
      text: 'Which collection type stores key-value pairs in C#?',
      options: ['List<T>', 'Queue<T>', 'Dictionary<TKey, TValue>', 'Stack<T>'],
      correctAnswer: 'Dictionary<TKey, TValue>',
      explanation: 'Dictionary<TKey, TValue> stores values by key.',
    },
    {
      id: 10,
      text: 'What keyword is used to create an object instance?',
      options: ['create', 'instanceof', 'new', 'make'],
      correctAnswer: 'new',
      explanation: 'new allocates and initializes a new object instance.',
    },
  ];
  const sqlQuizQuestions = [
    {
      id: 1,
      text: 'What does SQL stand for?',
      options: ['Structured Query Language', 'Simple Query Logic', 'System Query Layer', 'Sequential Question Language'],
      correctAnswer: 'Structured Query Language',
      explanation: 'SQL stands for Structured Query Language.',
    },
    {
      id: 2,
      text: 'Which SQL statement is used to retrieve data from a table?',
      options: ['GET', 'FETCH', 'SELECT', 'SHOW'],
      correctAnswer: 'SELECT',
      explanation: 'SELECT is used to read rows from tables.',
    },
    {
      id: 3,
      text: 'Which clause is used to filter rows?',
      options: ['ORDER BY', 'WHERE', 'GROUP BY', 'LIMIT'],
      correctAnswer: 'WHERE',
      explanation: 'WHERE applies conditions to filter returned rows.',
    },
    {
      id: 4,
      text: 'Which keyword sorts results in ascending or descending order?',
      options: ['SORT', 'ORDER BY', 'ARRANGE', 'GROUP BY'],
      correctAnswer: 'ORDER BY',
      explanation: 'ORDER BY controls sorting and supports ASC or DESC.',
    },
    {
      id: 5,
      text: 'Which clause is commonly used to return only the first N rows?',
      options: ['TOP', 'LIMIT', 'FIRST', 'RANGE'],
      correctAnswer: 'LIMIT',
      explanation: 'LIMIT restricts the number of rows returned.',
    },
    {
      id: 6,
      text: 'Which JOIN returns rows that have matching values in both tables?',
      options: ['LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN'],
      correctAnswer: 'INNER JOIN',
      explanation: 'INNER JOIN keeps only rows where join condition matches in both tables.',
    },
    {
      id: 7,
      text: 'Which function returns the number of rows?',
      options: ['SUM()', 'TOTAL()', 'COUNT()', 'ROWS()'],
      correctAnswer: 'COUNT()',
      explanation: 'COUNT() is used to count rows or non-null values.',
    },
    {
      id: 8,
      text: 'Which clause is required when using aggregate results by category?',
      options: ['GROUP BY', 'ORDER BY', 'WHERE', 'LIMIT'],
      correctAnswer: 'GROUP BY',
      explanation: 'GROUP BY groups rows so aggregate functions can be calculated per group.',
    },
    {
      id: 9,
      text: 'Which statement adds a new row into a table?',
      options: ['CREATE', 'INSERT INTO', 'UPDATE', 'ALTER'],
      correctAnswer: 'INSERT INTO',
      explanation: 'INSERT INTO adds new records to a table.',
    },
    {
      id: 10,
      text: 'Which statement changes existing values in a table?',
      options: ['CHANGE', 'MODIFY', 'UPDATE', 'REPLACE'],
      correctAnswer: 'UPDATE',
      explanation: 'UPDATE modifies existing rows, usually with a WHERE condition.',
    },
  ];
  const algorithmsQuizQuestions = [
    {
      id: 1,
      text: 'What is the main purpose of an algorithm?',
      options: ['Design UI screens', 'Store files', 'Solve a problem step-by-step', 'Manage server ports'],
      correctAnswer: 'Solve a problem step-by-step',
      explanation: 'An algorithm is a sequence of steps to solve a defined problem.',
    },
    {
      id: 2,
      text: 'Which notation describes growth rate as input size increases?',
      options: ['HTTP', 'Big-O', 'JSON', 'ASCII'],
      correctAnswer: 'Big-O',
      explanation: 'Big-O notation expresses how runtime or memory grows with input size.',
    },
    {
      id: 3,
      text: 'What is the time complexity of binary search on a sorted array?',
      options: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
      correctAnswer: 'O(log n)',
      explanation: 'Binary search halves the search space each step, giving logarithmic time.',
    },
    {
      id: 4,
      text: 'Which sorting algorithm has average time complexity O(n log n)?',
      options: ['Bubble sort', 'Selection sort', 'Merge sort', 'Insertion sort'],
      correctAnswer: 'Merge sort',
      explanation: 'Merge sort consistently runs in O(n log n) time on average and worst case.',
    },
    {
      id: 5,
      text: 'Which algorithm checks items one by one from start to end?',
      options: ['Binary search', 'Linear search', 'Depth-first search', 'Heap sort'],
      correctAnswer: 'Linear search',
      explanation: 'Linear search scans each element sequentially until a match is found.',
    },
    {
      id: 6,
      text: 'What is the worst-case time complexity of bubble sort?',
      options: ['O(log n)', 'O(n)', 'O(n^2)', 'O(n log n)'],
      correctAnswer: 'O(n^2)',
      explanation: 'Bubble sort may compare nearly all pairs in nested passes, yielding quadratic time.',
    },
    {
      id: 7,
      text: 'Which data structure is typically used for breadth-first search (BFS)?',
      options: ['Stack', 'Queue', 'Set', 'Hash map'],
      correctAnswer: 'Queue',
      explanation: 'BFS explores level-by-level and uses a queue to process nodes in FIFO order.',
    },
    {
      id: 8,
      text: 'What does space complexity measure?',
      options: ['Execution time only', 'Number of CPU cores', 'Memory usage growth', 'Internet speed'],
      correctAnswer: 'Memory usage growth',
      explanation: 'Space complexity captures how additional memory requirements grow with input size.',
    },
    {
      id: 9,
      text: 'Why are edge cases important when testing algorithms?',
      options: ['They improve UI colors', 'They reveal boundary-condition bugs', 'They increase file size', 'They remove all loops'],
      correctAnswer: 'They reveal boundary-condition bugs',
      explanation: 'Edge cases like empty inputs or single-element arrays often expose hidden logic errors.',
    },
    {
      id: 10,
      text: 'Which complexity is generally better for large n?',
      options: ['O(n^2)', 'O(n log n)', 'O(2^n)', 'O(n!)'],
      correctAnswer: 'O(n log n)',
      explanation: 'For large inputs, O(n log n) scales much better than quadratic or exponential complexities.',
    },
  ];

  await pool.query('DELETE FROM user_likes');
  await pool.query('DELETE FROM user_attempts');
  await pool.query('DELETE FROM article_view_logs');
  await pool.query('DELETE FROM articles');
  await pool.query('DELETE FROM quizzes');

  for (const a of articles) {
    const wordCount = a.content.split(/\s+/).length;
    const timeToRead = Math.ceil(wordCount / 200);

    await pool.query(
      'INSERT INTO articles (title, description, content, category, time_to_read, title_en, title_hy, description_en, description_hy, content_en, content_hy, category_en, category_hy, video_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)',
      [
        a.title,
        a.description,
        a.content,
        a.category,
        timeToRead,
        a.title,
        a.titleHy,
        a.description,
        a.descriptionHy,
        a.content,
        a.contentHy,
        a.category,
        a.categoryHy,
        a.videoId || null,
      ]
    );
  }

  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'HTML Fundamentals Quiz',
      'Small quiz database to practice core HTML concepts.',
      'html',
      JSON.stringify(htmlQuizQuestions),
      'HTML Fundamentals Quiz',
      'HTML-ի հիմունքների թեստ',
      'Small quiz database to practice core HTML concepts.',
      'Փոքր թեստերի հավաքածու՝ HTML-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(htmlQuizQuestions),
      JSON.stringify(htmlQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'CSS Fundamentals Quiz',
      'Small quiz database to practice core CSS concepts.',
      'css',
      JSON.stringify(cssQuizQuestions),
      'CSS Fundamentals Quiz',
      'CSS-ի հիմունքների թեստ',
      'Small quiz database to practice core CSS concepts.',
      'Փոքր թեստերի հավաքածու՝ CSS-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(cssQuizQuestions),
      JSON.stringify(cssQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'JavaScript Fundamentals Quiz',
      'Small quiz database to practice core JavaScript concepts.',
      'javascript',
      JSON.stringify(jsQuizQuestions),
      'JavaScript Fundamentals Quiz',
      '[HY] JavaScript Fundamentals Quiz',
      'Small quiz database to practice core JavaScript concepts.',
      '[HY] Small quiz database to practice core JavaScript concepts.',
      JSON.stringify(jsQuizQuestions),
      JSON.stringify(jsQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'React Fundamentals Quiz',
      'Small quiz database to practice core React concepts.',
      'react',
      JSON.stringify(reactQuizQuestions),
      'React Fundamentals Quiz',
      '[HY] React Fundamentals Quiz',
      'Small quiz database to practice core React concepts.',
      '[HY] Small quiz database to practice core React concepts.',
      JSON.stringify(reactQuizQuestions),
      JSON.stringify(reactQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Vite Fundamentals Quiz',
      'Small quiz database to practice core Vite concepts.',
      'vite',
      JSON.stringify(viteQuizQuestions),
      'Vite Fundamentals Quiz',
      '[HY] Vite Fundamentals Quiz',
      'Small quiz database to practice core Vite concepts.',
      '[HY] Small quiz database to practice core Vite concepts.',
      JSON.stringify(viteQuizQuestions),
      JSON.stringify(viteQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Python Fundamentals Quiz',
      'Small quiz database to practice core Python concepts.',
      'python',
      JSON.stringify(pythonQuizQuestions),
      'Python Fundamentals Quiz',
      '[HY] Python Fundamentals Quiz',
      'Small quiz database to practice core Python concepts.',
      '[HY] Small quiz database to practice core Python concepts.',
      JSON.stringify(pythonQuizQuestions),
      JSON.stringify(pythonQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'C++ Fundamentals Quiz',
      'Small quiz database to practice core C++ concepts.',
      'cpp',
      JSON.stringify(cppQuizQuestions),
      'C++ Fundamentals Quiz',
      '[HY] C++ Fundamentals Quiz',
      'Small quiz database to practice core C++ concepts.',
      '[HY] Small quiz database to practice core C++ concepts.',
      JSON.stringify(cppQuizQuestions),
      JSON.stringify(cppQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'C# Fundamentals Quiz',
      'Small quiz database to practice core C# concepts.',
      'csharp',
      JSON.stringify(csharpQuizQuestions),
      'C# Fundamentals Quiz',
      '[HY] C# Fundamentals Quiz',
      'Small quiz database to practice core C# concepts.',
      '[HY] Small quiz database to practice core C# concepts.',
      JSON.stringify(csharpQuizQuestions),
      JSON.stringify(csharpQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'SQL Fundamentals Quiz',
      'Small quiz database to practice core SQL concepts.',
      'sql',
      JSON.stringify(sqlQuizQuestions),
      'SQL Fundamentals Quiz',
      '[HY] SQL Fundamentals Quiz',
      'Small quiz database to practice core SQL concepts.',
      '[HY] Small quiz database to practice core SQL concepts.',
      JSON.stringify(sqlQuizQuestions),
      JSON.stringify(sqlQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Algorithms Fundamentals Quiz',
      'Small quiz database to practice core algorithm concepts.',
      'algorithms',
      JSON.stringify(algorithmsQuizQuestions),
      'Algorithms Fundamentals Quiz',
      '[HY] Algorithms Fundamentals Quiz',
      'Small quiz database to practice core algorithm concepts.',
      '[HY] Small quiz database to practice core algorithm concepts.',
      JSON.stringify(algorithmsQuizQuestions),
      JSON.stringify(algorithmsQuizQuestions),
    ]
  );

  await pool.query('DELETE FROM challenges');
  const challenges = [
    {
      title: 'Is Even',
      description: 'Write a function `isEven(n)` that returns `true` if `n` is even, otherwise `false`.',
      starterCode: 'function isEven(n) {\n  // your code here\n}',
      testCode: 'if (isEven(4) === true && isEven(7) === false && isEven(0) === true) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 50,
      difficulty: 'easy',
    },
    {
      title: 'Reverse String',
      description: 'Write a function `reverseString(str)` that returns the reversed string.',
      starterCode: 'function reverseString(str) {\n  // your code here\n}',
      testCode: 'if (reverseString("hello") === "olleh" && reverseString("a") === "a") { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 60,
      difficulty: 'easy',
    },
    {
      title: 'Factorial',
      description: 'Write a function `factorial(n)` that returns the factorial of `n` (`n >= 0`).',
      starterCode: 'function factorial(n) {\n  // your code here\n}',
      testCode: 'if (factorial(0) === 1 && factorial(5) === 120 && factorial(3) === 6) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 80,
      difficulty: 'easy',
    },
    {
      title: 'Find Max In Array',
      description: 'Write a function `findMax(arr)` that returns the largest number in an array.',
      starterCode: 'function findMax(arr) {\n  // your code here\n}',
      testCode: 'if (findMax([1, 3, 2]) === 3 && findMax([-5, -2, -9]) === -2) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 90,
      difficulty: 'easy',
    },
    {
      title: 'Count Vowels',
      description: 'Write a function `countVowels(str)` that returns the number of vowels in a string.',
      starterCode: 'function countVowels(str) {\n  // your code here\n}',
      testCode: 'if (countVowels("hello") === 2 && countVowels("xyz") === 0 && countVowels("AEIOU") === 5) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 100,
      difficulty: 'easy',
    },
    {
      title: 'Fibonacci',
      description: 'Write a function `fibonacci(n)` that returns the nth Fibonacci number (0-indexed).',
      starterCode: 'function fibonacci(n) {\n  // your code here\n}',
      testCode: 'if (fibonacci(0) === 0 && fibonacci(1) === 1 && fibonacci(7) === 13) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 120,
      difficulty: 'medium',
    },
    {
      title: 'Palindrome Check',
      description: 'Write a function `isPalindrome(str)` that returns true if a string reads the same backward.',
      starterCode: 'function isPalindrome(str) {\n  // your code here\n}',
      testCode: 'if (isPalindrome("racecar") === true && isPalindrome("hello") === false && isPalindrome("level") === true) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 130,
      difficulty: 'medium',
    },
    {
      title: 'Two Sum Indices',
      description: 'Write a function `twoSum(arr, target)` that returns indices of two numbers whose sum equals target.',
      starterCode: 'function twoSum(arr, target) {\n  // your code here\n}',
      testCode: 'const a = twoSum([2, 7, 11, 15], 9); const b = twoSum([3, 2, 4], 6); const okA = Array.isArray(a) && a.length === 2 && ((a[0] === 0 && a[1] === 1) || (a[0] === 1 && a[1] === 0)); const okB = Array.isArray(b) && b.length === 2 && ((b[0] === 1 && b[1] === 2) || (b[0] === 2 && b[1] === 1)); if (okA && okB) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 150,
      difficulty: 'medium',
    },
    {
      title: 'Chunk Array',
      description: 'Write a function `chunkArray(arr, size)` that splits an array into chunks of `size`.',
      starterCode: 'function chunkArray(arr, size) {\n  // your code here\n}',
      testCode: 'const out = chunkArray([1,2,3,4,5], 2); if (JSON.stringify(out) === JSON.stringify([[1,2],[3,4],[5]])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 160,
      difficulty: 'medium',
    },
    {
      title: 'Flatten One Level',
      description: 'Write a function `flattenOneLevel(arr)` that flattens an array by one level only.',
      starterCode: 'function flattenOneLevel(arr) {\n  // your code here\n}',
      testCode: 'const out = flattenOneLevel([1, [2, 3], [4], 5]); if (JSON.stringify(out) === JSON.stringify([1,2,3,4,5])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 180,
      difficulty: 'medium',
    },
    {
      title: 'Debounce Function',
      description: 'Write a function `debounce(fn, delay)` that delays execution and only runs the last call.',
      starterCode: 'function debounce(fn, delay) {\n  // your code here\n}',
      testCode: 'let count = 0; const inc = () => { count += 1; }; const d = debounce(inc, 40); d(); d(); d(); setTimeout(() => { if (count === 1) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); } }, 90);',
      xpReward: 220,
      difficulty: 'hard',
    },
    {
      title: 'Group By',
      description: 'Write a function `groupBy(arr, keyFn)` that groups array items by key function output.',
      starterCode: 'function groupBy(arr, keyFn) {\n  // your code here\n}',
      testCode: 'const out = groupBy(["one","two","three","four"], (x) => x.length); const ok = out[3] && out[3].length === 2 && out[4] && out[4].length === 1 && out[5] && out[5].length === 1; if (ok) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 260,
      difficulty: 'hard',
    },
    {
      title: 'Merge Intervals',
      description: 'Write a function `mergeIntervals(intervals)` that merges overlapping intervals.',
      starterCode: 'function mergeIntervals(intervals) {\n  // your code here\n}',
      testCode: 'const out = mergeIntervals([[1,3],[2,6],[8,10],[15,18]]); if (JSON.stringify(out) === JSON.stringify([[1,6],[8,10],[15,18]])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 300,
      difficulty: 'hard',
    },
  ];

  for (const c of challenges) {
    await pool.query(
      `
        INSERT INTO challenges (
          title, description, starter_code, test_code, xp_reward, difficulty,
          title_en, title_hy, description_en, description_hy
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `,
      [
        c.title,
        c.description,
        c.starterCode,
        c.testCode,
        c.xpReward,
        c.difficulty,
        c.title,
        `[HY] ${c.title}`,
        c.description,
        `[HY] ${c.description}`,
      ]
    );
  }

  console.log('Data seeded successfully with new schemas');
};

(async () => {
    await createTables();
    await seedData();
    pool.end();
})();
