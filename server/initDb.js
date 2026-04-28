require('dotenv').config();
const { Pool } = require('pg');

const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : new Pool({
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
      ADD COLUMN IF NOT EXISTS last_active_date DATE DEFAULT CURRENT_DATE,
      ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);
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

    // Quiz Results Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS quiz_results (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id),
        quiz_id INT REFERENCES quizzes(id),
        score INT NOT NULL,
        total INT NOT NULL,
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
      ADD COLUMN IF NOT EXISTS video_id VARCHAR(32),
      ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS featured_order INT;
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
  const featuredArticles = [
    {
      title: 'Algorithms: Core Concepts and Characteristics',
      description: 'A foundational overview of algorithms, their core properties, representations, and practical role in computing.',
      content: `## General Characteristics of Algorithms

An **algorithm** is a precise and finite sequence of actions designed to solve a specific problem. Algorithms form the foundation of programming, because every program ultimately implements a previously designed algorithm.

Algorithms are used in many fields, including mathematics, computer science, economics, medicine, and more. They make it possible to automate processes and solve problems efficiently.

## Main Properties of an Algorithm

A good algorithm should satisfy several important requirements:

* **Definiteness** - each step must be clear and unambiguous
* **Finiteness** - the algorithm must finish after a limited number of steps
* **Input** - it should accept initial data
* **Output** - it should produce a result
* **Efficiency** - it should use resources effectively

## Ways to Represent Algorithms

Algorithms can be represented in different forms:

1. **Textual form** - describing the steps in natural language
2. **Flowcharts** - graphical representation
3. **Pseudocode** - a formulation close to programming language syntax
4. **Programming language** - actual code

## Types of Algorithms

Algorithms can be classified by different criteria.

### 1. Structural Types

* **Sequential** - steps are executed one after another
* **Conditional** - conditions are used (\`if/else\`)
* **Iterative** - loops are used (\`for\`, \`while\`)

### 2. Functional Types

* **Search algorithms** - for finding elements in data
* **Sorting algorithms** - for arranging data
* **Graph algorithms** - for solving network-related problems
* **Numerical algorithms** - for mathematical calculations

## Examples of Algorithms

### Sequential Algorithm

Adding two numbers:

1. Enter \`a\` and \`b\`
2. Compute \`a + b\`
3. Output the result

### Conditional Algorithm

Checking whether a number is positive or negative:

1. Enter a number
2. If the number is greater than 0, print "positive"
3. Otherwise, print "negative"

### Iterative Algorithm

Summing the numbers from 1 to \`n\`:

1. Enter \`n\`
2. Set \`sum = 0\`
3. Repeat from \`i = 1\` to \`n\`
4. Update \`sum = sum + i\`
5. Output \`sum\`

## Algorithm Complexity

The efficiency of algorithms is evaluated through **complexity**, which shows how many resources, such as time and memory, are required.

**Time complexity** shows how fast the algorithm runs.  
**Space complexity** shows how much memory it uses.

Examples:

* \`O(1)\` - constant time
* \`O(n)\` - linear time
* \`O(n^2)\` - quadratic time

## The Role of Algorithms in Programming

Algorithms are at the core of programming. Programming, in practice, is the implementation of algorithms using programming languages.

Choosing the right algorithm helps ensure:

* faster program execution
* better resource usage
* more stable systems

## Applications of Algorithms

Algorithms are used in many areas:

* **Technology** - search engines, social networks, intelligent systems
* **Medicine** - diagnostics and data analysis
* **Finance** - risk analysis and forecasting
* **Transport** - route optimization
* **Artificial intelligence** - machine learning systems

## Conclusion

Algorithms are one of the foundations of modern programming and information technology. They provide logical and efficient ways to solve problems and support the creation of innovative systems in many domains.

The correct study and application of algorithms is important for every programmer, because algorithms shape the way complex problems are solved in an effective and optimized manner.`,
      category: 'Algorithms',
      titleHy: 'Ալգորիթմներ․ հիմնական հասկացություններ և հատկություններ',
      descriptionHy: 'Հիմնարար ակնարկ ալգորիթմների մասին՝ դրանց հատկությունների, ներկայացման ձևերի և կիրառական դերի շեշտադրմամբ։',
      contentHy: `## Ալգորիթմների ընդհանուր բնութագիրը

Ալգորիթմը գործողությունների հստակ և վերջավոր հաջորդականություն է, որը նախատեսված է որոշակի խնդրի լուծման համար։ Ալգորիթմները հանդիսանում են ծրագրավորման հիմքը, քանի որ յուրաքանչյուր ծրագիր իրականացնում է նախապես մշակված ալգորիթմ։

Ալգորիթմները կիրառվում են տարբեր ոլորտներում՝ մաթեմատիկա, ինֆորմատիկա, տնտեսություն, բժշկություն և այլն։ Դրանք թույլ են տալիս ավտոմատացնել գործընթացները և ապահովել խնդիրների արդյունավետ լուծում։

## Ալգորիթմի հիմնական հատկությունները

Լավ ալգորիթմը պետք է բավարարի մի շարք կարևոր պահանջների․

* **Հստակություն (Definiteness)** – յուրաքանչյուր քայլ պետք է լինի հստակ և միանշանակ
* **Ավարտելիություն (Finiteness)** – ալգորիթմը պետք է ավարտվի սահմանափակ քայլերից հետո
* **Մուտք (Input)** – պետք է ունենա սկզբնական տվյալներ
* **Ելք (Output)** – պետք է ապահովի արդյունք
* **Արդյունավետություն (Efficiency)** – պետք է օգտագործի նվազագույն ռեսուրսներ

## Ալգորիթմների ներկայացման ձևերը

Ալգորիթմները կարող են ներկայացվել տարբեր ձևերով՝

1. **Տեքստային ձևով** – քայլերի նկարագրություն բնական լեզվով
2. **Բլոկ-սխեմաներով (Flowchart)** – գրաֆիկական ներկայացում
3. **Կեղծ կոդով (Pseudocode)** – ծրագրավորման լեզվին մոտ ձևակերպում
4. **Ծրագրավորման լեզվով** – իրական կոդի տեսքով

## Ալգորիթմների տեսակները

Ալգորիթմները կարելի է դասակարգել տարբեր չափանիշներով։

### 1. Կառուցվածքային տեսակներ

* **Գծային (Sequential)** – քայլերը կատարվում են հերթականությամբ
* **Ճյուղավորվող (Conditional)** – կիրառվում են պայմաններ (if/else)
* **Կրկնվող (Iterative)** – կիրառվում են ցիկլեր (for, while)

### 2. Ֆունկցիոնալ տեսակներ

* **Որոնման ալգորիթմներ** – տվյալների մեջ տարր գտնելու համար
* **Տեսակավորման ալգորիթմներ** – տվյալների դասակարգման համար
* **Գրաֆների ալգորիթմներ** – ցանցային խնդիրների լուծման համար
* **Թվային ալգորիթմներ** – մաթեմատիկական հաշվարկների համար

## Ալգորիթմների օրինակներ

### Գծային ալգորիթմ

Երկու թվերի գումարում․

1. Մուտքագրել a և b
2. Գումարել a + b
3. Արտածել արդյունքը

### Ճյուղավորվող ալգորիթմ

Թվի դրական կամ բացասական լինելը․

1. Մուտքագրել թիվ
2. Եթե թիվ > 0 → տպել "դրական"
3. Այլապես → տպել "բացասական"

### Կրկնվող ալգորիթմ

1-ից n թվերի գումարը․

1. Մուտքագրել n
2. Սահմանել sum = 0
3. Կրկնել i=1-ից n
4. sum = sum + i
5. Արտածել sum

## Ալգորիթմների բարդությունը

Ալգորիթմների արդյունավետությունը գնահատվում է դրանց **բարդությամբ (complexity)**, որը ցույց է տալիս՝ որքան ռեսուրս (ժամանակ, հիշողություն) է պահանջվում։

Ժամանակային բարդություն (Time Complexity)– որքան արագ է աշխատում ալգորիթմը  
Հիշողության բարդություն (Space Complexity) – որքան հիշողություն է օգտագործվում

Օրինակ՝

* O(1) – հաստատուն ժամանակ
* O(n) – գծային ժամանակ
* O(n²) – քառակուսային ժամանակ

## Ալգորիթմների դերը ծրագրավորման մեջ

Ալգորիթմները հանդիսանում են ծրագրավորման հիմքը։ Ծրագրավորումը իրականում ալգորիթմների իրականացումն է ծրագրավորման լեզուներով։

Ալգորիթմների ճիշտ ընտրությունը ապահովում է՝

* ծրագրի արագ աշխատանք
* ռեսուրսների խնայողություն
* համակարգի կայունություն

## Ալգորիթմների կիրառությունը

Ալգորիթմները կիրառվում են բազմաթիվ ոլորտներում․

* **Տեխնոլոգիաներ** – որոնողական համակարգեր, սոցիալական ցանցեր
* **Բժշկություն** – ախտորոշում և տվյալների վերլուծություն
* **Ֆինանսներ** – ռիսկերի հաշվարկ և կանխատեսում
* **Տրանսպորտ** – երթուղիների օպտիմալացում
* **Արհեստական բանականություն** – մեքենայական ուսուցում

## Եզրակացություն

Ալգորիթմները հանդիսանում են ժամանակակից ծրագրավորման և տեղեկատվական տեխնոլոգիաների հիմքը։ Դրանք ապահովում են խնդիրների տրամաբանական և արդյունավետ լուծումը, ինչպես նաև նպաստում են տարբեր ոլորտներում նորարարական համակարգերի ստեղծմանը։

Ալգորիթմների ճիշտ ուսումնասիրությունն ու կիրառումը կարևոր է յուրաքանչյուր ծրագրավորողի համար, քանի որ դրանք ձևավորում են մտածողության այնպիսի համակարգ, որը թույլ է տալիս լուծել բարդ խնդիրներ արդյունավետ և օպտիմալ կերպով։`,
      categoryHy: 'Ալգորիթմներ',
      isFeatured: true,
      featuredOrder: 1,
    },
    {
      title: 'Programming: Essence, Languages, and Applications',
      description: 'A broad introduction to programming, from its core purpose and workflow to languages, tools, and real-world uses.',
      content: `## General Characteristics of Programming

Programming is the process of giving instructions to a computer in order to create programs that solve different problems. It forms the foundation of information technology and is used in nearly every field, from education to industry.

The main goal of programming is to develop programs that can automatically perform specific actions, either instead of a person or with their assistance.

## The Essence and Importance of Programming

Programming is not only the act of writing code, but also a special way of thinking that includes:

* problem analysis
* solution design
* algorithm development
* program implementation
* testing and improvement

Programming plays a major role in the modern world because it drives technological progress and the creation of innovation.

## Programming Languages

Programming languages are the means through which people communicate with computers. They can be divided into several groups.

### Low-Level Languages

These languages are close to the machine's own language, such as Assembly, and require very detailed control.

### High-Level Languages

These languages are easier for people to understand and are widely used. Examples include:

* C++
* Java
* Python
* JavaScript

These languages make it possible to create programs quickly and efficiently.

## Types of Programming

Programming can be classified according to the field of application.

### Web Programming

Used to build websites and web applications. Common technologies include HTML, CSS, and JavaScript.

### System Programming

Used to create operating systems and low-level system software.

### Application Programming

Used to build programs for end users, such as office applications.

### Mobile Programming

Used to create mobile applications.

## The Programming Process

Building a program usually passes through several stages:

1. **Problem definition** - understand what needs to be solved
2. **Analysis** - study the data and requirements
3. **Algorithm development** - outline the solution steps
4. **Coding** - write the program
5. **Testing** - find and fix errors
6. **Refinement** - improve the program

## Main Programming Concepts

### Variables

Used to store data.

### Conditional Statements (\`if/else\`)

Used to make decisions.

### Loops

Used to repeat actions.

### Functions

Reusable blocks of code.

## Programming Tools and Resources

To work effectively, programmers use a variety of tools:

* code editors such as Visual Studio Code
* databases such as MySQL
* frameworks such as Spring Framework
* version control systems such as Git

## Key Features of Programming

Programming has several important characteristics:

* it requires logical thinking
* it requires precision
* it has a creative side
* it requires constant development
* it is often carried out through teamwork

## Applications of Programming

Programming is applied in many fields:

* **Technology** - software, websites, and systems
* **Business** - data analysis and automation
* **Medicine** - diagnostic systems
* **Education** - learning platforms

## Advantages of Programming

* automates processes
* saves time and resources
* improves efficiency
* creates new opportunities

## Challenges of Programming

Despite its advantages, programming also includes several challenges:

* complexity for beginners
* a high chance of errors
* rapidly evolving technologies
* security risks

## Conclusion

Programming is one of the most important fields of the modern world because it supports technological development and the creation of innovation. It requires both theoretical knowledge and practical skills.

The correct application of programming makes it possible to solve complex problems, build efficient systems, and contribute to the development of many industries.`,
      category: 'Programming',
      titleHy: 'Ծրագրավորում․ էություն, լեզուներ և կիրառություններ',
      descriptionHy: 'Ծրագրավորման լայն ակնարկ՝ դրա նպատակից ու գործընթացից մինչև լեզուները, գործիքներն ու կիրառական ոլորտները։',
      contentHy: `## Ծրագրավորման ընդհանուր բնութագիրը

Ծրագրավորումը համակարգչին հրահանգներ տալու գործընթաց է, որի միջոցով ստեղծվում են ծրագրեր՝ տարբեր խնդիրների լուծման համար։ Այն հանդիսանում է տեղեկատվական տեխնոլոգիաների հիմքը և օգտագործվում է գրեթե բոլոր ոլորտներում՝ կրթությունից մինչև արդյունաբերություն։

Ծրագրավորման հիմնական նպատակն է մշակել այնպիսի ծրագրեր, որոնք կարող են ավտոմատ կերպով կատարել որոշակի գործողություններ՝ մարդու փոխարեն կամ նրա օգնությամբ։

## Ծրագրավորման էությունը և նշանակությունը

Ծրագրավորումը ոչ միայն կոդ գրելու գործընթաց է, այլ նաև մտածողության հատուկ ձև, որը ներառում է․

* խնդիրների վերլուծություն
* լուծման նախագծում
* ալգորիթմի մշակում
* ծրագրի իրականացում
* փորձարկում և բարելավում

Այն ունի մեծ նշանակություն ժամանակակից աշխարհում, քանի որ ապահովում է տեխնոլոգիական առաջընթացը և նորարարությունների ստեղծումը։

## Ծրագրավորման լեզուներ

Ծրագրավորման լեզուները այն միջոցներն են, որոնց միջոցով մարդը հաղորդակցվում է համակարգչի հետ։ Դրանք բաժանվում են մի քանի տեսակների․

### Ցածր մակարդակի լեզուներ

Այս լեզուները մոտ են համակարգչի լեզվին (օրինակ՝ Assembly) և պահանջում են մանրամասն կառավարում։

### Բարձր մակարդակի լեզուներ

Այս լեզուները ավելի հասկանալի են մարդու համար և լայնորեն կիրառվում են։ Օրինակներ՝

* C++
* Java
* Python
* JavaScript

Այս լեզուները թույլ են տալիս արագ և արդյունավետ ստեղծել ծրագրեր։

## Ծրագրավորման տեսակները

Ծրագրավորումը կարելի է դասակարգել ըստ կիրառման ոլորտների․

### Վեբ ծրագրավորում

Կիրառվում է կայքերի և վեբ հավելվածների ստեղծման համար։ Օգտագործվում են տեխնոլոգիաներ՝ HTML, CSS, JavaScript։

### Համակարգային ծրագրավորում

Ստեղծվում են օպերացիոն համակարգեր և համակարգային ծրագրեր։

### Կիրառական ծրագրավորում

Ստեղծվում են ծրագրեր՝ օգտատերերի համար (օրինակ՝ գրասենյակային ծրագրեր)։

### Մոբայլ ծրագրավորում

Կիրառվում է բջջային հավելվածների ստեղծման համար։

## Ծրագրավորման գործընթացը

Ծրագրի ստեղծումը անցնում է մի քանի փուլերով․

1. **Խնդրի ձևակերպում** – հասկանալ, թե ինչ խնդիր պետք է լուծվի
2. **Վերլուծություն** – ուսումնասիրել տվյալները և պահանջները
3. **Ալգորիթմի մշակում** – կազմել լուծման քայլերը
4. **Կոդավորում** – գրել ծրագիրը
5. **Փորձարկում** – գտնել և ուղղել սխալները
6. **Կատարելագործում** – բարելավել ծրագիրը

## Ծրագրավորման հիմնական հասկացություններ

### Փոփոխականներ (Variables)

Օգտագործվում են տվյալների պահպանման համար։

### Պայմանական օպերատորներ (if/else)

Օգտագործվում են որոշումներ ընդունելու համար։

### Ցիկլեր (Loops)

Կրկնում են գործողությունները։

### Ֆունկցիաներ (Functions)

Կոդի հատվածներ, որոնք կարելի է բազմակի օգտագործել։

## Ծրագրավորման միջոցներ և գործիքներ

Ծրագրավորման արդյունավետ իրականացման համար օգտագործվում են տարբեր գործիքներ․

* Կոդի խմբագիրներ, օրինակ՝ Visual Studio Code
* Տվյալների բազաներ, օրինակ՝ MySQL
* Framework-ներ, օրինակ՝ Spring Framework
* Վարկածների կառավարման համակարգեր (Git)

## Ծրագրավորման առանձնահատկությունները

Ծրագրավորումը ունի մի շարք կարևոր հատկանիշներ․

* պահանջում է տրամաբանական մտածողություն
* պահանջում է ճշգրտություն
* ունի ստեղծագործական բնույթ
* պահանջում է մշտական զարգացում
* հաճախ իրականացվում է թիմային աշխատանքով

## Ծրագրավորման կիրառությունը

Ծրագրավորումը կիրառվում է բազմաթիվ ոլորտներում․

* **Տեխնոլոգիաներ** – ստեղծվում են ծրագրեր, կայքեր և համակարգեր
* **Բիզնես** – կիրառվում է տվյալների վերլուծության և ավտոմատացման համար
* **Բժշկություն** – օգտագործվում է ախտորոշման համակարգերում
* **Կրթություն** – օգտագործվում են ուսուցման հարթակներ

## Ծրագրավորման առավելությունները

* ավտոմատացնում է գործընթացները
* խնայում է ժամանակ և ռեսուրսներ
* բարձրացնում է արդյունավետությունը
* ստեղծում է նոր հնարավորություններ

## Ծրագրավորման խնդիրները

Չնայած առավելություններին, կան նաև որոշ խնդիրներ․

* բարդություն սկսնակների համար
* սխալների մեծ հավանականություն
* արագ զարգացող տեխնոլոգիաներ
* անվտանգության ռիսկեր

## Եզրակացություն

Ծրագրավորումը հանդիսանում է ժամանակակից աշխարհի կարևորագույն ոլորտներից մեկը, որը ապահովում է տեխնոլոգիական զարգացումը և նորարարությունների ստեղծումը։ Այն պահանջում է ինչպես տեսական գիտելիքներ, այնպես էլ գործնական հմտություններ։

Ծրագրավորման ճիշտ կիրառումը հնարավորություն է տալիս լուծել բարդ խնդիրներ, ստեղծել արդյունավետ համակարգեր և նպաստել տարբեր ոլորտների զարգացմանը։`,
      categoryHy: 'Ծրագրավորում',
      isFeatured: true,
      featuredOrder: 2,
    },
    {
      title: 'Algorithmization and Programming: How They Work Together',
      description: 'An explanation of the connection between algorithm design and programming, from theory to practical implementation.',
      content: `## Algorithmization and Programming

Two important concepts stand at the foundation of modern information technology: **algorithmization** and **programming**. Together, they form the basis of computer science and support the solution of problems ranging from simple calculations to complex systems.

## The Essence of Algorithmization

Algorithmization is the process of developing a clear and logical sequence of steps for solving a problem. These steps must be simple, understandable, and complete so that they can be carried out by a computer.

An algorithm should have the following characteristics:

* clarity and unambiguity
* finiteness
* input and output data
* efficiency

Algorithmization represents the **theoretical stage** of problem solving, where the structure of the solution is formed.

## The Essence of Programming

Programming is the process of implementing algorithms by means of programming languages. It enables the computer to perform the actions that are described in the algorithm.

Programming includes several important stages:

* problem analysis
* algorithm development
* writing code
* testing and fixing errors
* program improvement

In this way, programming represents the **practical stage**, where the algorithm is transformed into a real program.

## The Relationship Between Algorithmization and Programming

Algorithmization and programming are closely connected and cannot exist independently of each other.

* The algorithm is the foundation of the program
* Programming implements the algorithm
* Without an algorithm, a program becomes disorganized and inefficient
* Without programming, an algorithm remains only a theoretical idea

This connection can be represented by the following chain:

**Problem → Algorithm → Program → Result**

In other words, the algorithm is the "thought-out solution," while the program is the realization of that solution.

## The Role of the Algorithm in Programming

The quality of an algorithm strongly influences how a program performs:

* a good algorithm → a fast and efficient program
* a poor algorithm → a slow and non-optimal program

The algorithm determines:

* how data is processed
* in what order operations are carried out
* how many resources are used

## Joint Use of Algorithmization and Programming

Combining algorithmization and programming makes it possible to build a wide range of systems:

* websites and applications
* banking and financial systems
* games and multimedia software
* artificial intelligence systems
* automated control systems

In all these areas, algorithms provide the logic, while programming makes that logic operational.

## Example: Solving a Simple Problem

**Problem** - calculate the sum of the numbers from 1 to \`n\`

### Algorithm (Pseudocode)

1. Enter \`n\`
2. \`sum = 0\`
3. Repeat from \`i = 1\` to \`n\`
4. \`sum = sum + i\`
5. Output \`sum\`

### Programming Example (JavaScript)

\`\`\`javascript
let n = 5;
let sum = 0;

for (let i = 1; i <= n; i++) {
    sum += i;
}

console.log(sum);
\`\`\`

This example shows how an algorithm is transformed into a working program.

## The Role of Algorithmization and Programming in the Modern World

These two areas strongly influence social and technological development.

### Technology

Algorithms power search engines, social networks, and artificial intelligence.

### Education

Programming has become an important educational direction that develops logical thinking.

### Business

Data analysis and automation are implemented through algorithms and software systems.

### Medicine

They are used in diagnostic and treatment-related systems.

## Algorithmic Thinking

Algorithmization contributes to the development of **algorithmic thinking**, which is important not only in programming but also in solving everyday problems.

It includes:

* breaking a problem into smaller parts
* building a logical sequence
* searching for optimal solutions

## Conclusion

Algorithmization and programming are interconnected and inseparable processes that together ensure effective problem solving. The algorithm shapes the idea and structure of the solution, while programming turns it into reality.

The combination of these two areas is essential for the development of modern technologies and remains one of the primary tools of every programmer.`,
      category: 'Algorithmization and Programming',
      titleHy: 'Ալգորիթմացում և ծրագրավորում․ ինչպես են գործում միասին',
      descriptionHy: 'Ալգորիթմացման և ծրագրավորման կապի բացատրություն՝ տեսական փուլից մինչև գործնական իրականացում։',
      contentHy: `## Ալգորիթմացում և ծրագրավորում

Ժամանակակից տեղեկատվական տեխնոլոգիաների հիմքում ընկած են երկու կարևոր հասկացություններ՝ **ալգորիթմացումը** և **ծրագրավորումը**։ Այս երկուսը հանդիսանում են համակարգչային գիտության հիմքը և ապահովում են տարբեր խնդիրների լուծումը՝ սկսած պարզ հաշվարկներից մինչև բարդ համակարգերի ստեղծում։

## Ալգորիթմացման էությունը

Ալգորիթմացումը գործընթաց է, որի ընթացքում մշակվում է խնդրի լուծման հստակ և տրամաբանական քայլերի հաջորդականություն։ Այս քայլերը պետք է լինեն պարզ, հասկանալի և ավարտուն, որպեսզի հնարավոր լինի դրանք իրականացնել համակարգչի միջոցով։

Ալգորիթմը պետք է ունենա հետևյալ հատկանիշները․

* հստակություն և միանշանակություն
* ավարտելիություն
* մուտքային և ելքային տվյալներ
* արդյունավետություն

Ալգորիթմացումը հանդիսանում է խնդրի լուծման **տեսական փուլը**, որտեղ ձևավորվում է լուծման կառուցվածքը։

## Ծրագրավորման էությունը

Ծրագրավորումը ալգորիթմների իրականացման գործընթացն է ծրագրավորման լեզուների միջոցով։ Այն թույլ է տալիս համակարգչին կատարել այն գործողությունները, որոնք նկարագրված են ալգորիթմում։

Ծրագրավորումը ներառում է մի քանի կարևոր փուլեր․

* խնդրի վերլուծություն
* ալգորիթմի մշակում
* կոդի գրառում
* փորձարկում և սխալների ուղղում
* ծրագրի կատարելագործում

Այսպիսով, ծրագրավորումը հանդիսանում է **գործնական փուլ**, որտեղ ալգորիթմը վերածվում է իրական ծրագրի։

## Ալգորիթմացման և ծրագրավորման փոխկապակցվածությունը

Ալգորիթմացումը և ծրագրավորումը սերտորեն կապված են և չեն կարող գոյություն ունենալ միմյանցից անկախ։

* Ալգորիթմը հանդիսանում է ծրագրի հիմքը
* Ծրագրավորումը իրականացնում է ալգորիթմը
* Առանց ալգորիթմի՝ ծրագիրը կլինի անկազմակերպ և ոչ արդյունավետ
* Առանց ծրագրավորման՝ ալգորիթմը կմնա միայն տեսական գաղափար

Այս կապը կարելի է ներկայացնել հետևյալ շղթայով․

**Խնդիր → Ալգորիթմ → Ծրագիր → Արդյունք**

Այսինքն՝ ալգորիթմը «մտածված լուծումն է», իսկ ծրագիրը՝ այդ լուծման իրականացումը։

## Ալգորիթմի դերը ծրագրավորման մեջ

Ալգորիթմի որակը մեծապես ազդում է ծրագրի աշխատանքի վրա․

* լավ ալգորիթմ → արագ և արդյունավետ ծրագիր
* վատ ալգորիթմ → դանդաղ և ոչ օպտիմալ ծրագիր

Ալգորիթմը որոշում է՝

* ինչպես են մշակվում տվյալները
* ինչ հերթականությամբ են կատարվում գործողությունները
* ինչքան ռեսուրս է օգտագործվում

## Ծրագրավորման և ալգորիթմացման համատեղ կիրառությունը

Ծրագրավորման և ալգորիթմացման համադրումը թույլ է տալիս ստեղծել տարբեր համակարգեր․

* վեբ կայքեր և հավելվածներ
* բանկային և ֆինանսական համակարգեր
* խաղեր և մուլտիմեդիա ծրագրեր
* արհեստական բանականության համակարգեր
* ավտոմատացված կառավարման համակարգեր

Այս ոլորտներում ալգորիթմները ապահովում են տրամաբանությունը, իսկ ծրագրավորումը՝ դրանց իրականացումը։

## Օրինակ՝ պարզ խնդրի լուծում

**Խնդիր** – հաշվել 1-ից n թվերի գումարը

### Ալգորիթմ (կեղծ կոդ)

1. Մուտքագրել n
2. sum = 0
3. Կրկնել i = 1-ից n
4. sum = sum + i
5. Արտածել sum

### Ծրագրավորում (օրինակ՝ JavaScript)

\`\`\`javascript
let n = 5;
let sum = 0;

for (let i = 1; i <= n; i++) {
    sum += i;
}

console.log(sum);
\`\`\`

Այս օրինակը ցույց է տալիս, թե ինչպես է ալգորիթմը վերածվում ծրագրի։

## Ալգորիթմացման և ծրագրավորման դերը ժամանակակից աշխարհում

Այս երկու ոլորտները մեծ ազդեցություն ունեն հասարակության զարգացման վրա․

### Տեխնոլոգիաներ

Ալգորիթմները կառավարում են որոնողական համակարգերը, սոցիալական ցանցերը և արհեստական բանականությունը։

### Կրթություն

Ծրագրավորումը դարձել է կարևոր ուսումնական ուղղություն, որը զարգացնում է տրամաբանական մտածողությունը։

### Բիզնես

Տվյալների վերլուծությունը և ավտոմատացումը իրականացվում են ալգորիթմների միջոցով։

### Բժշկություն

Օգտագործվում են հիվանդությունների ախտորոշման և բուժման համակարգերում։

## Ալգորիթմական մտածողություն

Ալգորիթմացումը նպաստում է **ալգորիթմական մտածողության զարգացմանը**, որը կարևոր է ոչ միայն ծրագրավորման, այլ նաև առօրյա խնդիրների լուծման համար։

Այն ներառում է․

* խնդրի բաժանում փոքր մասերի
* տրամաբանական հաջորդականության կառուցում
* օպտիմալ լուծումների որոնում

## Եզրակացություն

Ալգորիթմացումը և ծրագրավորումը հանդիսանում են փոխկապակցված և անբաժանելի գործընթացներ, որոնք միասին ապահովում են խնդիրների արդյունավետ լուծումը։ Ալգորիթմը ձևավորում է լուծման գաղափարը և կառուցվածքը, իսկ ծրագրավորումը այն դարձնում է իրականություն։

Այս երկու ոլորտների համադրումը կարևոր է ժամանակակից տեխնոլոգիաների զարգացման համար և հանդիսանում է ծրագրավորողների հիմնական գործիքներից մեկը։`,
      categoryHy: 'Ալգորիթմացում և ծրագրավորում',
      isFeatured: true,
      featuredOrder: 3,
    },
  ];

  const articles = [
    ...featuredArticles,
    {
      title: 'Introduction to JavaScript',
      description: 'Overview of what JavaScript is and what it can do in the browser and outside.',
      content: `## What is JavaScript?

**JavaScript** is a high-level, interpreted programming language that powers the interactive web. It runs in every modern browser and, thanks to **Node.js**, also on servers.

## Where it's used
- **Frontend** — DOM manipulation, animations, SPAs (React, Vue, Svelte)
- **Backend** — APIs and servers with Node.js, Deno, Bun
- **Mobile** — React Native, Ionic
- **Desktop** — Electron, Tauri

## A tiny example
\`\`\`js
function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("World"));
\`\`\`

## Key language features
| Feature | Description |
| --- | --- |
| Dynamic typing | Variables change types at runtime |
| First-class functions | Functions are values, can be passed around |
| Event loop | Non-blocking, asynchronous by design |
| Prototypal inheritance | Objects inherit directly from other objects |

## Why learn it?
> Over **98% of websites** use JavaScript on the client side.

It pairs tightly with **HTML** and **CSS** — together they form the foundation of every web app you use daily.`,
      category: 'JavaScript',
      titleHy: 'Ներածություն JavaScript-ին',
      descriptionHy: 'Ակնարկ, թե ինչ է JavaScript-ը և ինչ կարող է անել բրաուզերում ու դրանից դուրս։',
      contentHy: `## Ի՞նչ է JavaScript-ը

**JavaScript**-ը բարձր մակարդակի, մեկնաբանվող ծրագրավորման լեզու է, որը կազմում է ինտերակտիվ վեբի հիմքը։ Այն գործում է բոլոր ժամանակակից բրաուզերներում, իսկ **Node.js**-ի շնորհիվ՝ նաև սերվերներում։

## Որտե՞ղ է օգտագործվում
- **Frontend** — DOM-ի մանիպուլյացիա, անիմացիաներ, SPA-ներ (React, Vue, Svelte)
- **Backend** — API-ներ և սերվերներ Node.js, Deno, Bun-ով
- **Mobile** — React Native, Ionic
- **Desktop** — Electron, Tauri

## Փոքր օրինակ
\`\`\`js
function greet(name) {
  return \`Բարև, \${name}!\`;
}

console.log(greet("Աշխարհ"));
\`\`\`

## Լեզվի հիմնական հատկությունները
| Հատկություն | Նկարագրություն |
| --- | --- |
| Դինամիկ տիպավորում | Փոփոխականները կարող են փոխել տիպը աշխատանքի ընթացքում |
| Ֆունկցիաները որպես արժեքներ | Ֆունկցիաները կարելի է փոխանցել, վերադարձնել |
| Event loop | Ոչ-արգելափակող, ասինխրոն մոդել |
| Prototype-ի ժառանգություն | Օբյեկտները ժառանգում են ուղիղ այլ օբյեկտներից |

## Ինչու՞ սովորել
> Վեբ կայքերի **98%-ից ավելին** օգտագործում են JavaScript։

Այն սերտորեն աշխատում է **HTML**-ի ու **CSS**-ի հետ — միասին դրանք ձևավորում են ամեն վեբ հավելվածի հիմքը։`,
      categoryHy: 'JavaScript',
      videoId: 'DHjqpvDnNGE',
    },
    {
      title: 'Complete HTML Basics: Structure, Semantic Tags, and Forms',
      description: 'One complete HTML guide covering page structure, semantic elements, and forms.',
      content: `## What is HTML?

**HTML** (HyperText Markup Language) defines the **structure** of web pages. It's the skeleton — CSS adds styling, JavaScript adds behavior.

## Basic page structure
\`\`\`html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>My Page</title>
  </head>
  <body>
    <h1>Hello, world!</h1>
    <p>Welcome to my first page.</p>
  </body>
</html>
\`\`\`

## Semantic tags
Semantic HTML uses meaningful tags so browsers, search engines, and screen readers understand your content:

- \`<header>\` — top of page / section
- \`<nav>\` — navigation links
- \`<main>\` — primary content (only one per page)
- \`<section>\` — thematic grouping
- \`<article>\` — self-contained piece (blog post, card)
- \`<footer>\` — bottom of page / section

## Forms
Forms collect user input. A minimal login form:

\`\`\`html
<form action="/login" method="POST">
  <label for="email">Email</label>
  <input id="email" type="email" required />

  <label for="pwd">Password</label>
  <input id="pwd" type="password" required />

  <button type="submit">Log in</button>
</form>
\`\`\`

> **Tip:** Always pair \`<label for="...">\` with \`<input id="...">\` for accessibility.

## Common input types
| Type | Purpose |
| --- | --- |
| \`text\` | Single-line text |
| \`email\` | Email addresses (validates format) |
| \`password\` | Masked input |
| \`number\` | Numeric spinner |
| \`checkbox\` | On/off toggle |
| \`date\` | Date picker |`,
      category: 'HTML',
      titleHy: 'HTML-ի ամբողջական հիմունքներ․ կառուցվածք, սեմանտիկ պիտակներ և ձևեր',
      descriptionHy: 'HTML-ի ամբողջական ուղեցույց՝ էջի կառուցվածքի, սեմանտիկ տարրերի և ձևերի մասին։',
      contentHy: `## Ի՞նչ է HTML-ը

**HTML** (HyperText Markup Language)-ը սահմանում է վեբ էջերի **կառուցվածքը**։ Այն «կմախքն» է — CSS-ը ձևավորում է արտաքինը, JavaScript-ն ավելացնում է վարքագիծ։

## Էջի հիմնական կառուցվածքը
\`\`\`html
<!DOCTYPE html>
<html lang="hy">
  <head>
    <meta charset="UTF-8" />
    <title>Իմ էջը</title>
  </head>
  <body>
    <h1>Բարև, աշխարհ։</h1>
    <p>Բարի գալուստ իմ առաջին էջը։</p>
  </body>
</html>
\`\`\`

## Սեմանտիկ պիտակներ
Սեմանտիկ HTML-ն օգտագործում է իմաստալից պիտակներ, որպեսզի բրաուզերները, որոնողական համակարգերը և screen reader-ները հասկանան բովանդակությունը․

- \`<header>\` — էջի / բաժնի վերին մասը
- \`<nav>\` — նավիգացիայի հղումներ
- \`<main>\` — հիմնական բովանդակություն (մեկ՝ մեկ էջում)
- \`<section>\` — թեմատիկ խումբ
- \`<article>\` — ինքնուրույն միավոր (բլոգի գրառում, քարտ)
- \`<footer>\` — էջի / բաժնի ներքևը

## Ձևեր
Ձևերը հավաքում են օգտատիրոջ տվյալները։ Մինիմալ login ձև․

\`\`\`html
<form action="/login" method="POST">
  <label for="email">Email</label>
  <input id="email" type="email" required />

  <label for="pwd">Գաղտնաբառ</label>
  <input id="pwd" type="password" required />

  <button type="submit">Մուտք</button>
</form>
\`\`\`

> **Խորհուրդ։** Միշտ կապեք \`<label for="...">\`-ը \`<input id="...">\`-ի հետ՝ accessibility-ի համար։

## Ընդհանուր input տիպեր

| Տիպ | Նպատակ |
| --- | --- |
| \`text\` | Մեկ տողով տեքստ |
| \`email\` | Email հասցեներ (ստուգում է ֆորմատը) |
| \`password\` | Թաքնված մուտք |
| \`number\` | Թվային դաշտ |
| \`checkbox\` | Միացված/Անջատված |
| \`date\` | Ամսաթվի ընտրիչ |`,
      categoryHy: 'HTML',
      videoId: 'ok6CAzh0grY',
    },
    {
      title: 'CSS Fundamentals: Selectors, Box Model, and Layout',
      description: 'One complete CSS article covering selectors, the box model, and modern layout basics.',
      content: `## What is CSS?

**CSS** (Cascading Style Sheets) controls how HTML elements look — colors, fonts, spacing, layout, animations.

## Selectors
Three common selector types:

\`\`\`css
/* Element selector */
p { color: #333; }

/* Class selector */
.btn { background: #3b82f6; }

/* ID selector */
#hero { padding: 2rem; }
\`\`\`

## The Box Model
Every element is a box with four layers:

| Layer | Description |
| --- | --- |
| **Content** | The actual text or image |
| **Padding** | Space inside the border |
| **Border** | The edge of the box |
| **Margin** | Space outside the border |

\`\`\`css
.card {
  padding: 1rem;      /* inside */
  border: 1px solid #ddd;
  margin: 2rem;       /* outside */
}
\`\`\`

## Modern layout: Flexbox & Grid
**Flexbox** — one-dimensional (row *or* column):

\`\`\`css
.row {
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}
\`\`\`

**Grid** — two-dimensional (rows *and* columns):

\`\`\`css
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}
\`\`\`

> **Rule of thumb:** use Flex for components, Grid for page layouts.

## Responsive design
\`\`\`css
@media (max-width: 768px) {
  .gallery { grid-template-columns: 1fr; }
}
\`\`\``,
      category: 'CSS',
      titleHy: 'CSS-ի հիմունքներ․ ընտրիչներ, box model և դասավորություն',
      descriptionHy: 'CSS-ի ամբողջական հոդված՝ ընտրիչների, box model-ի և ժամանակակից դասավորության հիմունքների մասին։',
      contentHy: `## Ի՞նչ է CSS-ը

**CSS** (Cascading Style Sheets)-ը վերահսկում է HTML տարրերի տեսքը — գույները, տառատեսակները, տարածությունը, դասավորությունը, անիմացիաները։

## Ընտրիչներ
Երեք հիմնական տիպեր․

\`\`\`css
/* Element ընտրիչ */
p { color: #333; }

/* Class ընտրիչ */
.btn { background: #3b82f6; }

/* ID ընտրիչ */
#hero { padding: 2rem; }
\`\`\`

## Box Model
Յուրաքանչյուր տարր չորս շերտով արկղ է․

| Շերտ | Նկարագրություն |
| --- | --- |
| **Content** | Բուն տեքստը կամ պատկերը |
| **Padding** | Տարածությունը սահմանի ներսում |
| **Border** | Արկղի եզրը |
| **Margin** | Տարածությունը սահմանից դուրս |

\`\`\`css
.card {
  padding: 1rem;      /* ներսում */
  border: 1px solid #ddd;
  margin: 2rem;       /* դրսում */
}
\`\`\`

## Ժամանակակից դասավորություն․ Flexbox և Grid
**Flexbox** — մեկ չափանի (տող *կամ* սյունակ)․

\`\`\`css
.row {
  display: flex;
  gap: 1rem;
  justify-content: space-between;
}
\`\`\`

**Grid** — երկչափ (տողեր *և* սյունակներ)․

\`\`\`css
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
}
\`\`\`

> **Կանոն։** Flex՝ կոմպոնենտների համար, Grid՝ էջի դասավորության համար։

## Ռեսպոնսիվ դիզայն
\`\`\`css
@media (max-width: 768px) {
  .gallery { grid-template-columns: 1fr; }
}
\`\`\``,
      categoryHy: 'CSS',
      videoId: 'OEV8gMkCHXQ',
    },
    {
      title: 'React Basics: Components, Props, State, and Effects',
      description: 'A beginner-friendly React article covering the core building blocks used in real apps.',
      content: `## What is React?

**React** is a JavaScript library for building user interfaces from reusable **components**. Each component is a function that returns UI based on data.

## A simple component
\`\`\`jsx
function Welcome({ name }) {
  return <h1>Hello, {name}!</h1>;
}

// Usage
<Welcome name="Alice" />
\`\`\`

## Props vs. State
| Concept | Who owns it | Can change? |
| --- | --- | --- |
| **Props** | Parent component | Read-only in child |
| **State** | The component itself | Yes, via setter |

## Using state
\`\`\`jsx
import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);

  return (
    <button onClick={() => setCount(count + 1)}>
      Clicked {count} times
    </button>
  );
}
\`\`\`

## Side effects with \`useEffect\`
Run code when the component mounts or when dependencies change:

\`\`\`jsx
import { useEffect, useState } from 'react';

function UserProfile({ userId }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetch(\`/api/users/\${userId}\`)
      .then((res) => res.json())
      .then(setUser);
  }, [userId]); // re-runs when userId changes

  if (!user) return <p>Loading…</p>;
  return <h2>{user.name}</h2>;
}
\`\`\`

> **Golden rule:** keep components small, focused, and predictable.`,
      category: 'React',
      titleHy: 'React-ի հիմունքներ․ կոմպոնենտներ, props, state և effects',
      descriptionHy: 'React-ի սկսնակներին հարմար հոդված՝ իրական հավելվածներում կիրառվող հիմնական շինարարական բլոկների մասին։',
      contentHy: `## Ի՞նչ է React-ը

**React**-ը JavaScript գրադարան է՝ վերօգտագործելի **կոմպոնենտներից** UI կառուցելու համար։ Յուրաքանչյուր կոմպոնենտ ֆունկցիա է, որը տվյալների հիման վրա վերադարձնում է UI։

## Պարզ կոմպոնենտ
\`\`\`jsx
function Welcome({ name }) {
  return <h1>Բարև, {name}!</h1>;
}

// Օգտագործում
<Welcome name="Անի" />
\`\`\`

## Props-ը vs. State-ը
| Հասկացություն | Ում է պատկանում | Փոխվու՞մ է |
| --- | --- | --- |
| **Props** | Ծնող կոմպոնենտին | Child-ում՝ միայն կարդալի |
| **State** | Ինք կոմպոնենտին | Այո, setter-ի միջոցով |

## State-ի օգտագործումը
\`\`\`jsx
import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);

  return (
    <button onClick={() => setCount(count + 1)}>
      Սեղմված է {count} անգամ
    </button>
  );
}
\`\`\`

## Side effects՝ \`useEffect\`-ով
Գործարկել կոդը, երբ կոմպոնենտը mount է լինում կամ dependency-ն փոխվում է․

\`\`\`jsx
import { useEffect, useState } from 'react';

function UserProfile({ userId }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    fetch(\`/api/users/\${userId}\`)
      .then((res) => res.json())
      .then(setUser);
  }, [userId]); // կրկին գործարկվում է userId-ի փոփոխության դեպքում

  if (!user) return <p>Բեռնվում է…</p>;
  return <h2>{user.name}</h2>;
}
\`\`\`

> **Ոսկե կանոն։** Պահեք կոմպոնենտները փոքր, ֆոկուսված և կանխատեսելի։`,
      categoryHy: 'React',
      videoId: 'Tn6-PIqc4UM',
    },
    {
      title: 'Vite Basics: Fast Dev Server, Build, and Project Setup',
      description: 'A practical Vite guide covering why it is fast and how to use it in daily frontend work.',
      content: `## What is Vite?

**Vite** (French for *"fast"*) is a modern frontend build tool built for **speed** and **simplicity**. It serves files with native **ES modules** during development, so startup is nearly instant.

## Why it's fast
- **No bundling in dev** — uses the browser's native ESM
- **Hot Module Replacement (HMR)** — updates appear in milliseconds
- **Pre-bundled dependencies** via esbuild (~10–100× faster than webpack)
- **Rollup** for optimized production builds

## Create a new project
\`\`\`bash
npm create vite@latest my-app
cd my-app
npm install
npm run dev
\`\`\`

## Common commands
| Command | What it does |
| --- | --- |
| \`npm run dev\` | Start the dev server with HMR |
| \`npm run build\` | Produce optimized assets in \`dist/\` |
| \`npm run preview\` | Preview the production build locally |

## Config example
\`\`\`js
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
  resolve: {
    alias: { '@': '/src' },
  },
});
\`\`\`

> Vite works equally well for tiny prototypes and production apps.`,
      category: 'Vite',
      titleHy: 'Vite-ի հիմունքներ․ արագ dev սերվեր, build և նախագծի կարգավորում',
      descriptionHy: 'Գործնական Vite ուղեցույց՝ ինչու է այն արագ և ինչպես օգտագործել առօրյա frontend աշխատանքում։',
      contentHy: `## Ի՞նչ է Vite-ը

**Vite**-ը (ֆրանսերեն՝ *«արագ»*) ժամանակակից frontend build գործիք է՝ կենտրոնացած **արագության** և **պարզության** վրա։ Development-ի ընթացքում այն սպասարկում է ֆայլերը native **ES modules**-ով, ուստի մեկնարկը գրեթե ակնթարթային է։

## Ինչու՞ է արագ
- **Dev-ում bundling չկա** — օգտագործում է բրաուզերի native ESM-ը
- **Hot Module Replacement (HMR)** — փոփոխությունները երևում են millisecond-ների ընթացքում
- **Pre-bundled dependencies** esbuild-ով (~10–100× ավելի արագ, քան webpack-ը)
- **Rollup**՝ օպտիմիզացված production build-ների համար

## Ստեղծել նոր նախագիծ
\`\`\`bash
npm create vite@latest my-app
cd my-app
npm install
npm run dev
\`\`\`

## Հիմնական հրամանները
| Հրաման | Ինչ է անում |
| --- | --- |
| \`npm run dev\` | Սկսում է dev սերվերը HMR-ով |
| \`npm run build\` | Ստեղծում է օպտիմիզացված ֆայլեր \`dist/\` պանակում |
| \`npm run preview\` | Դիտում է production build-ը լոկալ |

## Կարգավորման օրինակ
\`\`\`js
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
  resolve: {
    alias: { '@': '/src' },
  },
});
\`\`\`

> Vite-ը հավասարապես լավ է աշխատում փոքր նախատիպերի և production հավելվածների համար։`,
      categoryHy: 'Vite',
    },
    {
      title: 'SQL Basics: SELECT, WHERE, JOIN, and Aggregation',
      description: 'A practical SQL beginner article covering core queries used in real database tasks.',
      content: `## What is SQL?

**SQL** (Structured Query Language) is used to read and manage data in relational databases like **PostgreSQL**, **MySQL**, and **SQLite**.

## Basic SELECT
\`\`\`sql
SELECT id, name, email
FROM users
WHERE active = true
ORDER BY name ASC
LIMIT 10;
\`\`\`

## Filtering with WHERE
| Operator | Example |
| --- | --- |
| \`=\`, \`<>\` | \`status = 'active'\` |
| \`LIKE\` | \`email LIKE '%@gmail.com'\` |
| \`IN\` | \`role IN ('admin', 'editor')\` |
| \`BETWEEN\` | \`age BETWEEN 18 AND 30\` |
| \`IS NULL\` | \`deleted_at IS NULL\` |

## JOIN — combining tables
\`\`\`sql
SELECT u.name, o.total
FROM users u
INNER JOIN orders o ON o.user_id = u.id
WHERE o.created_at > '2026-01-01';
\`\`\`

**JOIN types:** \`INNER\`, \`LEFT\`, \`RIGHT\`, \`FULL\`.

## Aggregation
\`\`\`sql
SELECT
  category,
  COUNT(*)    AS total,
  AVG(price)  AS avg_price,
  MAX(price)  AS top_price
FROM products
GROUP BY category
HAVING COUNT(*) > 5;
\`\`\`

> **Safety tip:** always use **parameterized queries** — never interpolate user input into SQL strings.`,
      category: 'SQL',
      titleHy: 'SQL-ի հիմունքներ․ SELECT, WHERE, JOIN և ագրեգացիա',
      descriptionHy: 'Գործնական SQL հոդված սկսնակների համար՝ իրական տվյալների բազայի առաջադրանքներում օգտագործվող հիմնական հարցումների մասին։',
      contentHy: `## Ի՞նչ է SQL-ը

**SQL** (Structured Query Language)-ը օգտագործվում է ռելացիոն տվյալների բազաներում՝ **PostgreSQL**, **MySQL**, **SQLite**, տվյալներ կարդալու և կառավարելու համար։

## Հիմնական SELECT
\`\`\`sql
SELECT id, name, email
FROM users
WHERE active = true
ORDER BY name ASC
LIMIT 10;
\`\`\`

## Զտում WHERE-ով
| Օպերատոր | Օրինակ |
| --- | --- |
| \`=\`, \`<>\` | \`status = 'active'\` |
| \`LIKE\` | \`email LIKE '%@gmail.com'\` |
| \`IN\` | \`role IN ('admin', 'editor')\` |
| \`BETWEEN\` | \`age BETWEEN 18 AND 30\` |
| \`IS NULL\` | \`deleted_at IS NULL\` |

## JOIN — աղյուսակների միավորում
\`\`\`sql
SELECT u.name, o.total
FROM users u
INNER JOIN orders o ON o.user_id = u.id
WHERE o.created_at > '2026-01-01';
\`\`\`

**JOIN տիպեր․** \`INNER\`, \`LEFT\`, \`RIGHT\`, \`FULL\`։

## Ագրեգացիա
\`\`\`sql
SELECT
  category,
  COUNT(*)    AS total,
  AVG(price)  AS avg_price,
  MAX(price)  AS top_price
FROM products
GROUP BY category
HAVING COUNT(*) > 5;
\`\`\`

> **Անվտանգության խորհուրդ։** Միշտ օգտագործեք **parameterized queries** — երբեք user input-ը մի ուղիղ ներդրեք SQL string-ում։`,
      categoryHy: 'SQL',
    },
    {
      title: 'Python Basics: Syntax, Data Types, and Control Flow',
      description: 'A beginner-friendly Python article covering the fundamentals used in real programs.',
      content: `## What is Python?

**Python** is a readable, high-level language used for web development, automation, data science, ML, and scripting. Its clean syntax makes it a top choice for beginners and pros alike.

## Hello, World
\`\`\`python
def greet(name: str) -> str:
    return f"Hello, {name}!"

print(greet("World"))
\`\`\`

## Core data types
| Type | Example |
| --- | --- |
| \`int\` | \`42\` |
| \`float\` | \`3.14\` |
| \`str\` | \`"hello"\` |
| \`bool\` | \`True\` / \`False\` |
| \`list\` | \`[1, 2, 3]\` |
| \`tuple\` | \`(1, 2)\` |
| \`dict\` | \`{"name": "Ada"}\` |
| \`set\` | \`{1, 2, 3}\` |

## Control flow
\`\`\`python
numbers = [1, 2, 3, 4, 5]

for n in numbers:
    if n % 2 == 0:
        print(f"{n} is even")
    else:
        print(f"{n} is odd")
\`\`\`

## List comprehensions
A uniquely Pythonic tool — concise and readable:

\`\`\`python
squares = [n * n for n in range(10) if n % 2 == 0]
# [0, 4, 16, 36, 64]
\`\`\`

## Functions and modules
\`\`\`python
# math_utils.py
def add(a, b):
    return a + b

# main.py
from math_utils import add
print(add(2, 3))   # 5
\`\`\`

> **Tip:** Python uses **indentation** (4 spaces) instead of braces — it's part of the syntax.`,
      category: 'Python',
      titleHy: 'Python-ի հիմունքներ․ շարահյուսություն, տվյալների տիպեր և կառավարման հոսք',
      descriptionHy: 'Python-ի սկսնակներին հարմար հոդված՝ իրական ծրագրերում կիրառվող հիմունքների մասին։',
      contentHy: `## Ի՞նչ է Python-ը

**Python**-ը ընթեռնելի, բարձր մակարդակի լեզու է՝ վեբ մշակման, ավտոմատացման, data science-ի, ML-ի և սցենարների համար։ Իր մաքուր շարահյուսությունն այն դարձնում է լավագույն ընտրություն ինչպես սկսնակների, այնպես էլ պրոֆեսիոնալների համար։

## Hello, World
\`\`\`python
def greet(name: str) -> str:
    return f"Բարև, {name}!"

print(greet("Աշխարհ"))
\`\`\`

## Հիմնական տվյալների տիպեր
| Տիպ | Օրինակ |
| --- | --- |
| \`int\` | \`42\` |
| \`float\` | \`3.14\` |
| \`str\` | \`"hello"\` |
| \`bool\` | \`True\` / \`False\` |
| \`list\` | \`[1, 2, 3]\` |
| \`tuple\` | \`(1, 2)\` |
| \`dict\` | \`{"name": "Ada"}\` |
| \`set\` | \`{1, 2, 3}\` |

## Կառավարման հոսք
\`\`\`python
numbers = [1, 2, 3, 4, 5]

for n in numbers:
    if n % 2 == 0:
        print(f"{n}-ը զույգ է")
    else:
        print(f"{n}-ը կենտ է")
\`\`\`

## List comprehension
Python-ի եզակի և հարմար գործիք․

\`\`\`python
squares = [n * n for n in range(10) if n % 2 == 0]
# [0, 4, 16, 36, 64]
\`\`\`

## Ֆունկցիաներ և մոդուլներ
\`\`\`python
# math_utils.py
def add(a, b):
    return a + b

# main.py
from math_utils import add
print(add(2, 3))   # 5
\`\`\`

> **Խորհուրդ։** Python-ը օգտագործում է **indentation** (4 բացատ)՝ փակագծերի փոխարեն — դա շարահյուսության մասն է։`,
      categoryHy: 'Python',
    },
    {
      title: 'C++ Basics: Syntax, Types, and Object-Oriented Programming',
      description: 'A beginner-friendly C++ article covering core syntax, memory basics, and OOP concepts.',
      content: `## What is C++?

**C++** is a powerful general-purpose language used in **systems programming**, **game engines** (Unreal), **embedded**, and **performance-critical** applications. It adds OOP and generics on top of C.

## Hello, World
\`\`\`cpp
#include <iostream>

int main() {
    std::cout << "Hello, World!\\n";
    return 0;
}
\`\`\`

## Core types
| Type | Size | Example |
| --- | --- | --- |
| \`int\` | 4 bytes | \`42\` |
| \`double\` | 8 bytes | \`3.14\` |
| \`char\` | 1 byte | \`'A'\` |
| \`bool\` | 1 byte | \`true\` |
| \`std::string\` | varies | \`"hello"\` |

## Classes and OOP
\`\`\`cpp
class Animal {
public:
    Animal(std::string name) : name_(name) {}
    virtual void speak() const {
        std::cout << name_ << " makes a sound\\n";
    }
private:
    std::string name_;
};

class Dog : public Animal {
public:
    using Animal::Animal;
    void speak() const override {
        std::cout << "Woof!\\n";
    }
};
\`\`\`

## Memory: smart pointers (modern C++)
\`\`\`cpp
#include <memory>

auto dog = std::make_unique<Dog>("Rex");
dog->speak();   // automatically freed
\`\`\`

> **RAII rule:** resources are owned by objects — when the object dies, the resource is released. No leaks.`,
      category: 'C++',
      titleHy: 'C++-ի հիմունքներ․ շարահյուսություն, տիպեր և օբյեկտ-կողմնորոշված ծրագրավորում',
      descriptionHy: 'C++-ի սկսնակներին հարմար հոդված՝ հիմնական շարահյուսության, հիշողության հիմունքների և ՕԿԾ հասկացությունների մասին։',
      contentHy: `## Ի՞նչ է C++-ը

**C++**-ը հզոր, ընդհանուր նշանակության լեզու է՝ **համակարգային ծրագրավորման**, **խաղային շարժիչների** (Unreal), **embedded**-ի և **արտադրողականության համար կարևոր** հավելվածների համար։ Այն C-ի վրա ավելացնում է OOP-ը և generic-ները։

## Hello, World
\`\`\`cpp
#include <iostream>

int main() {
    std::cout << "Բարև, Աշխարհ!\\n";
    return 0;
}
\`\`\`

## Հիմնական տիպեր
| Տիպ | Չափ | Օրինակ |
| --- | --- | --- |
| \`int\` | 4 բայթ | \`42\` |
| \`double\` | 8 բայթ | \`3.14\` |
| \`char\` | 1 բայթ | \`'A'\` |
| \`bool\` | 1 բայթ | \`true\` |
| \`std::string\` | փոփոխական | \`"hello"\` |

## Classes և OOP
\`\`\`cpp
class Animal {
public:
    Animal(std::string name) : name_(name) {}
    virtual void speak() const {
        std::cout << name_ << " ձայն է հանում\\n";
    }
private:
    std::string name_;
};

class Dog : public Animal {
public:
    using Animal::Animal;
    void speak() const override {
        std::cout << "Հաֆ!\\n";
    }
};
\`\`\`

## Հիշողություն․ smart pointers (ժամանակակից C++)
\`\`\`cpp
#include <memory>

auto dog = std::make_unique<Dog>("Ռեքս");
dog->speak();   // ավտոմատ ազատվում է
\`\`\`

> **RAII կանոն։** Ռեսուրսները պատկանում են օբյեկտներին — երբ օբյեկտը մահանում է, ռեսուրսը ազատվում է։ Արտահոսքեր չկան։`,
      categoryHy: 'C++',
    },
    {
      title: 'C# Basics: Syntax, OOP, and .NET Essentials',
      description: 'A beginner-friendly C# article covering syntax, object-oriented programming, and core .NET concepts.',
      content: `## What is C#?

**C#** is a modern, strongly typed language developed by **Microsoft**. It's widely used for:
- Web backends (ASP.NET Core)
- Desktop apps (WPF, WinUI, MAUI)
- Cloud services (Azure)
- Game development (**Unity**)

## Hello, World
\`\`\`csharp
using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello, World!");
    }
}
\`\`\`

## Core types and collections
| Type | Example |
| --- | --- |
| \`int\`, \`long\` | \`42\` |
| \`double\`, \`decimal\` | \`3.14m\` |
| \`bool\` | \`true\` |
| \`string\` | \`"hello"\` |
| \`List<T>\` | \`new List<int>{1,2,3}\` |
| \`Dictionary<K,V>\` | \`new Dictionary<string,int>()\` |

## Classes and interfaces
\`\`\`csharp
public interface IGreeter {
    string Greet(string name);
}

public class EnglishGreeter : IGreeter {
    public string Greet(string name) => $"Hello, {name}!";
}

var greeter = new EnglishGreeter();
Console.WriteLine(greeter.Greet("Alice"));
\`\`\`

## LINQ — querying collections
\`\`\`csharp
var numbers = new[] { 1, 2, 3, 4, 5, 6 };

var evenSquares = numbers
    .Where(n => n % 2 == 0)
    .Select(n => n * n)
    .ToList();
// [4, 16, 36]
\`\`\`

> **Tip:** C# combines the safety of strong typing with modern features like \`async/await\`, pattern matching, and records.`,
      category: 'C#',
      titleHy: 'C#-ի հիմունքներ․ շարահյուսություն, ՕԿԾ և .NET-ի հիմնական գիտելիքներ',
      descriptionHy: 'C#-ի սկսնակներին հարմար հոդված՝ շարահյուսության, օբյեկտ-կողմնորոշված ծրագրավորման և .NET-ի հիմնական հասկացությունների մասին։',
      contentHy: `## Ի՞նչ է C#-ը

**C#**-ը **Microsoft**-ի կողմից մշակված ժամանակակից, ուժեղ տիպավորված լեզու է։ Լայնորեն օգտագործվում է՝
- Վեբ backend-ների համար (ASP.NET Core)
- Desktop ծրագրերի (WPF, WinUI, MAUI)
- Ամպային ծառայությունների (Azure)
- Խաղային մշակման (**Unity**)

## Hello, World
\`\`\`csharp
using System;

class Program {
    static void Main() {
        Console.WriteLine("Բարև, Աշխարհ!");
    }
}
\`\`\`

## Հիմնական տիպեր և հավաքածուներ
| Տիպ | Օրինակ |
| --- | --- |
| \`int\`, \`long\` | \`42\` |
| \`double\`, \`decimal\` | \`3.14m\` |
| \`bool\` | \`true\` |
| \`string\` | \`"hello"\` |
| \`List<T>\` | \`new List<int>{1,2,3}\` |
| \`Dictionary<K,V>\` | \`new Dictionary<string,int>()\` |

## Classes և interfaces
\`\`\`csharp
public interface IGreeter {
    string Greet(string name);
}

public class ArmenianGreeter : IGreeter {
    public string Greet(string name) => $"Բարև, {name}!";
}

var greeter = new ArmenianGreeter();
Console.WriteLine(greeter.Greet("Անի"));
\`\`\`

## LINQ — հավաքածուների հարցումներ
\`\`\`csharp
var numbers = new[] { 1, 2, 3, 4, 5, 6 };

var evenSquares = numbers
    .Where(n => n % 2 == 0)
    .Select(n => n * n)
    .ToList();
// [4, 16, 36]
\`\`\`

> **Խորհուրդ։** C#-ը միավորում է ուժեղ տիպավորման անվտանգությունը ժամանակակից հատկությունների հետ՝ \`async/await\`, pattern matching, records։`,
      categoryHy: 'C#',
    },
    {
      title: 'Algorithms Basics: Complexity, Searching, and Sorting',
      description: 'A beginner-friendly algorithms article covering big-O, search methods, and common sorting patterns.',
      content: `## What is an algorithm?

An **algorithm** is a step-by-step procedure for solving a problem. A good algorithm is **correct**, **efficient**, and **easy to understand**.

## Big-O — time complexity
Big-O describes how running time grows as input size \`n\` increases:

| Notation | Name | Example |
| --- | --- | --- |
| \`O(1)\` | Constant | Array index access |
| \`O(log n)\` | Logarithmic | Binary search |
| \`O(n)\` | Linear | Simple loop |
| \`O(n log n)\` | Linearithmic | Merge sort |
| \`O(n²)\` | Quadratic | Nested loops |
| \`O(2ⁿ)\` | Exponential | Naive recursion |

## Searching

### Linear search — O(n)
\`\`\`js
function linearSearch(arr, target) {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === target) return i;
  }
  return -1;
}
\`\`\`

### Binary search — O(log n), sorted array only
\`\`\`js
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
\`\`\`

## Sorting overview
| Algorithm | Time | Space | Stable |
| --- | --- | --- | --- |
| Bubble Sort | O(n²) | O(1) | Yes |
| Insertion Sort | O(n²) | O(1) | Yes |
| Merge Sort | O(n log n) | O(n) | Yes |
| Quicksort | O(n log n) avg | O(log n) | No |

> **Problem-solving tip:** start small, handle edge cases, optimize only when measurements demand it.`,
      category: 'Algorithms',
      titleHy: 'Ալգորիթմների հիմունքներ․ բարդություն, որոնում և դասավորություն',
      descriptionHy: 'Ալգորիթմների սկսնակներին հարմար հոդված՝ big-O-ի, որոնման մեթոդների և դասավորության ընդհանուր օրինաչափությունների մասին։',
      contentHy: `## Ի՞նչ է ալգորիթմը

**Ալգորիթմը** քայլ առ քայլ ընթացակարգ է՝ խնդիր լուծելու համար։ Լավ ալգորիթմը **ճիշտ** է, **արդյունավետ** և **հեշտ ընկալելի**։

## Big-O — ժամանակային բարդություն
Big-O-ն նկարագրում է, թե ինչպես է գործարկման ժամանակը աճում \`n\` մուտքի չափի հետ․

| Նշում | Անուն | Օրինակ |
| --- | --- | --- |
| \`O(1)\` | Հաստատուն | Array-ի ինդեքսով մուտք |
| \`O(log n)\` | Լոգարիթմական | Binary search |
| \`O(n)\` | Գծային | Պարզ loop |
| \`O(n log n)\` | Գծային-լոգ | Merge sort |
| \`O(n²)\` | Քառակուսային | Ներդրված loop-ներ |
| \`O(2ⁿ)\` | Էքսպոնենցիալ | Naive ռեկուրսիա |

## Որոնում

### Գծային որոնում — O(n)
\`\`\`js
function linearSearch(arr, target) {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === target) return i;
  }
  return -1;
}
\`\`\`

### Binary search — O(log n), միայն դասավորված array-ում
\`\`\`js
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
\`\`\`

## Դասավորության ակնարկ
| Ալգորիթմ | Ժամանակ | Հիշողություն | Stable |
| --- | --- | --- | --- |
| Bubble Sort | O(n²) | O(1) | Այո |
| Insertion Sort | O(n²) | O(1) | Այո |
| Merge Sort | O(n log n) | O(n) | Այո |
| Quicksort | O(n log n) միջ. | O(log n) | Ոչ |

> **Խորհուրդ։** Սկսեք փոքր օրինակներից, մշակեք edge cases, օպտիմիզացրեք միայն երբ չափումները ցույց են տալիս կարիքը։`,
      categoryHy: 'Ալգորիթմներ',
    },
    {
      title: 'TypeScript Basics: Types, Interfaces, and Generics',
      description: 'A practical TypeScript article covering types, interfaces, and generics for safer JavaScript.',
      content: `## What is TypeScript?

**TypeScript** is a superset of JavaScript that adds **static types**. It compiles to plain JS but catches errors at build time instead of runtime.

## Basic types
\`\`\`ts
let name: string = "Alice";
let age: number = 30;
let isAdmin: boolean = false;
let tags: string[] = ["js", "ts"];
let user: { id: number; name: string } = { id: 1, name: "Alice" };
\`\`\`

## Interfaces
\`\`\`ts
interface User {
  id: number;
  name: string;
  email?: string;   // optional
}

function greet(user: User): string {
  return \`Hello, \${user.name}!\`;
}
\`\`\`

## Generics
Reusable types that work with any type:

\`\`\`ts
function first<T>(arr: T[]): T | undefined {
  return arr[0];
}

first<number>([1, 2, 3]);   // 1
first<string>(["a", "b"]);  // "a"
\`\`\`

## Why use TypeScript?
| Benefit | Impact |
| --- | --- |
| Catch bugs early | Before they reach production |
| Autocomplete | Faster development |
| Self-documenting | Types describe intent |
| Refactor safely | Compiler catches breakage |

> **Tip:** Start with \`// @ts-check\` in a JS file to get type-checking without full migration.`,
      category: 'TypeScript',
      titleHy: 'TypeScript-ի հիմունքներ․ տիպեր, interface-ներ և generic-ներ',
      descriptionHy: 'Գործնական TypeScript հոդված՝ տիպերի, interface-ների և generic-ների մասին։',
      contentHy: `## Ի՞նչ է TypeScript-ը

**TypeScript**-ը JavaScript-ի superset է, որն ավելացնում է **ստատիկ տիպեր**։ Այն կոմպիլվում է մաքուր JS-ի, բայց սխալները բռնում է build-ի պահին՝ ոչ runtime-ում։

## Հիմնական տիպեր
\`\`\`ts
let name: string = "Անի";
let age: number = 30;
let isAdmin: boolean = false;
let tags: string[] = ["js", "ts"];
let user: { id: number; name: string } = { id: 1, name: "Անի" };
\`\`\`

## Interface-ներ
\`\`\`ts
interface User {
  id: number;
  name: string;
  email?: string;   // ոչ պարտադիր
}

function greet(user: User): string {
  return \`Բարև, \${user.name}!\`;
}
\`\`\`

## Generic-ներ
Վերօգտագործելի տիպեր, որոնք աշխատում են ցանկացած տիպի հետ․

\`\`\`ts
function first<T>(arr: T[]): T | undefined {
  return arr[0];
}

first<number>([1, 2, 3]);   // 1
first<string>(["a", "b"]);  // "a"
\`\`\`

## Ինչու՞ օգտագործել TypeScript
| Առավելություն | Ազդեցություն |
| --- | --- |
| Վաղ սխալների հայտնաբերում | Մինչ production հասնելը |
| Autocomplete | Արագ մշակում |
| Ինքնաբացատրվող | Տիպերը նկարագրում են նպատակը |
| Անվտանգ refactoring | Compiler-ը բռնում է խախտումները |

> **Խորհուրդ։** Սկսեք \`// @ts-check\`-ով JS ֆայլում՝ առանց լիարժեք migration-ի։`,
      categoryHy: 'TypeScript',
    },
    {
      title: 'Git Basics: Commits, Branches, and Merging',
      description: 'A beginner-friendly Git guide covering the commands every developer uses daily.',
      content: `## What is Git?

**Git** is a distributed version control system that tracks changes to your code, lets multiple people collaborate, and helps you undo mistakes.

## The essential workflow
\`\`\`bash
# Clone an existing repo
git clone https://github.com/user/project.git

# Make changes, then...
git status                    # see what's changed
git add file.js               # stage changes
git commit -m "Add feature"   # save a snapshot
git push                      # send to remote
\`\`\`

## Branches
Branches let you work on features without breaking main:

\`\`\`bash
git checkout -b feature/login   # create + switch
# ...make changes + commits...
git checkout main
git merge feature/login         # bring changes in
\`\`\`

## Everyday commands
| Command | What it does |
| --- | --- |
| \`git log --oneline\` | Show commit history |
| \`git diff\` | See unstaged changes |
| \`git stash\` | Temporarily save work |
| \`git pull\` | Get latest from remote |
| \`git reset HEAD~1\` | Undo last commit (keep files) |

## A good commit message
\`\`\`
feat(auth): add JWT refresh endpoint

- Refresh tokens expire after 7 days
- Revoked tokens are stored in Redis
\`\`\`

> **Rule of thumb:** commit often, push daily, always pull before you start working.`,
      category: 'Git',
      titleHy: 'Git-ի հիմունքներ․ commit-ներ, branch-ներ և merge',
      descriptionHy: 'Git-ի սկսնակների ուղեցույց՝ ամենօրյա օգտագործվող հրամաններով։',
      contentHy: `## Ի՞նչ է Git-ը

**Git**-ը բաշխված version control համակարգ է, որը հետևում է կոդի փոփոխություններին, թույլ է տալիս շատերին համագործակցել և հետ շրջել սխալները։

## Հիմնական աշխատանքային հոսքը
\`\`\`bash
# Clone արել գոյություն ունեցող repo
git clone https://github.com/user/project.git

# Փոփոխություններ անել, այնուհետև...
git status                    # տեսնել ինչ է փոխվել
git add file.js               # stage արել փոփոխությունները
git commit -m "Ավելացնել feature"   # պահպանել snapshot
git push                      # ուղարկել remote-ին
\`\`\`

## Branch-ներ
Branch-ները թույլ են տալիս աշխատել feature-ների վրա՝ առանց main-ը խախտելու․

\`\`\`bash
git checkout -b feature/login   # ստեղծել + անցնել
# ...փոփոխություններ + commit-ներ...
git checkout main
git merge feature/login         # բերել փոփոխությունները
\`\`\`

## Ամենօրյա հրամաններ
| Հրաման | Ինչ է անում |
| --- | --- |
| \`git log --oneline\` | Ցույց է տալիս commit պատմությունը |
| \`git diff\` | Unstaged փոփոխություններ |
| \`git stash\` | Ժամանակավոր պահել աշխատանքը |
| \`git pull\` | Ստանալ remote-ից վերջին տարբերակը |
| \`git reset HEAD~1\` | Հետ շրջել վերջին commit-ը (ֆայլերը պահելով) |

## Լավ commit-ի հաղորդագրություն
\`\`\`
feat(auth): ավելացնել JWT refresh endpoint

- Refresh token-ները ժամկետանց են 7 օրից
- Հետկանչված token-ները պահվում են Redis-ում
\`\`\`

> **Կանոն։** Commit անեք հաճախ, push արեք օրական, միշտ pull արեք աշխատանքից առաջ։`,
      categoryHy: 'Git',
    },
    {
      title: 'Node.js Basics: Runtime, Modules, and npm',
      description: 'A practical Node.js article covering what it is and how to build simple backend apps.',
      content: `## What is Node.js?

**Node.js** is a JavaScript runtime built on Chrome's **V8 engine** that runs JS **outside the browser** — perfect for servers, CLIs, and tooling.

## A minimal HTTP server
\`\`\`js
const http = require('node:http');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Hello from Node!' }));
});

server.listen(3000, () => {
  console.log('Listening on http://localhost:3000');
});
\`\`\`

## npm — the package manager
\`\`\`bash
npm init -y               # create package.json
npm install express       # add a dependency
npm install -D nodemon    # dev-only dependency
npm run start             # run a script
\`\`\`

## ES modules vs CommonJS
| Feature | CommonJS | ES Modules |
| --- | --- | --- |
| Import | \`require('fs')\` | \`import fs from 'fs'\` |
| Export | \`module.exports\` | \`export default\` |
| Use in | Default | \`"type": "module"\` |

## Express in 10 lines
\`\`\`js
import express from 'express';

const app = express();
app.use(express.json());

app.get('/api/users', (req, res) => {
  res.json([{ id: 1, name: 'Alice' }]);
});

app.listen(3000);
\`\`\`

> **Tip:** use \`nodemon\` in dev for auto-reload on file changes.`,
      category: 'Node.js',
      titleHy: 'Node.js-ի հիմունքներ․ runtime, modules և npm',
      descriptionHy: 'Գործնական Node.js հոդված՝ ինչ է դա և ինչպես կառուցել պարզ backend հավելվածներ։',
      contentHy: `## Ի՞նչ է Node.js-ը

**Node.js**-ը JavaScript runtime է՝ կառուցված Chrome-ի **V8 շարժիչի** վրա, որը գործարկում է JS-ը **բրաուզերից դուրս** — իդեալական է սերվերների, CLI-ների և tooling-ի համար։

## Մինիմալ HTTP սերվեր
\`\`\`js
const http = require('node:http');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Բարև Node-ից!' }));
});

server.listen(3000, () => {
  console.log('Listening on http://localhost:3000');
});
\`\`\`

## npm — package manager-ը
\`\`\`bash
npm init -y               # ստեղծել package.json
npm install express       # ավելացնել dependency
npm install -D nodemon    # միայն dev-ի dependency
npm run start             # գործարկել script
\`\`\`

## ES modules vs CommonJS
| Հատկություն | CommonJS | ES Modules |
| --- | --- | --- |
| Import | \`require('fs')\` | \`import fs from 'fs'\` |
| Export | \`module.exports\` | \`export default\` |
| Օգտագործում | Լռելյայն | \`"type": "module"\` |

## Express՝ 10 տողով
\`\`\`js
import express from 'express';

const app = express();
app.use(express.json());

app.get('/api/users', (req, res) => {
  res.json([{ id: 1, name: 'Անի' }]);
});

app.listen(3000);
\`\`\`

> **Խորհուրդ։** dev-ում օգտագործեք \`nodemon\`՝ ֆայլի փոփոխության պահին ավտոմատ վերագործարկման համար։`,
      categoryHy: 'Node.js',
    },
    {
      title: 'Docker Basics: Images, Containers, and Compose',
      description: 'A practical Docker guide covering containers, images, and how to compose multi-service apps.',
      content: `## What is Docker?

**Docker** packages applications and their dependencies into **containers** — lightweight, portable units that run identically on any machine.

## Key concepts
| Concept | Description |
| --- | --- |
| **Image** | A blueprint (read-only template) |
| **Container** | A running instance of an image |
| **Dockerfile** | Instructions to build an image |
| **Registry** | Where images are stored (e.g. Docker Hub) |

## A minimal Dockerfile
\`\`\`dockerfile
FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --production

COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
\`\`\`

## Everyday commands
\`\`\`bash
docker build -t my-app .           # build an image
docker run -p 3000:3000 my-app     # run a container
docker ps                          # list running containers
docker logs <id>                   # view logs
docker exec -it <id> sh            # shell into container
\`\`\`

## Docker Compose — multi-service apps
\`\`\`yaml
# docker-compose.yml
services:
  api:
    build: ./server
    ports: ["3000:3000"]
    depends_on: [db]

  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
\`\`\`

> Then just run \`docker compose up\` and your whole stack starts.`,
      category: 'Docker',
      titleHy: 'Docker-ի հիմունքներ․ images, containers և Compose',
      descriptionHy: 'Գործնական Docker ուղեցույց՝ container-ների, image-ների և multi-service հավելվածների մասին։',
      contentHy: `## Ի՞նչ է Docker-ը

**Docker**-ը փաթեթավորում է հավելվածները և իրենց dependencies-ը **container**-ներում — թեթև, փոխադրելի միավորներում, որոնք գործարկվում են նույնական ցանկացած մեքենայի վրա։

## Հիմնական հասկացություններ
| Հասկացություն | Նկարագրություն |
| --- | --- |
| **Image** | Նախագիծ (միայն կարդալի template) |
| **Container** | Image-ի գործարկվող instance |
| **Dockerfile** | Image-ի կառուցման հրահանգներ |
| **Registry** | Image-ների պահեստ (օր.՝ Docker Hub) |

## Մինիմալ Dockerfile
\`\`\`dockerfile
FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --production

COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
\`\`\`

## Ամենօրյա հրամաններ
\`\`\`bash
docker build -t my-app .           # կառուցել image
docker run -p 3000:3000 my-app     # գործարկել container
docker ps                          # ցույց տալ գործարկվող container-ները
docker logs <id>                   # log-երը դիտել
docker exec -it <id> sh            # մտնել container-ի shell
\`\`\`

## Docker Compose — multi-service հավելվածներ
\`\`\`yaml
# docker-compose.yml
services:
  api:
    build: ./server
    ports: ["3000:3000"]
    depends_on: [db]

  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: secret
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:
\`\`\`

> Այնուհետև պարզապես գործարկեք \`docker compose up\`, և ձեր ամբողջ stack-ը կսկսի։`,
      categoryHy: 'Docker',
    },
    {
      title: 'Testing Fundamentals: Unit, Integration, and E2E',
      description: 'Practical intro to software testing with examples in JavaScript using Jest and Playwright.',
      content: `## Why test your code?

Tests give you **confidence** to change code without breaking things. A well-tested codebase is faster to maintain, easier to onboard, and safer to deploy.

## The testing pyramid
| Layer | Scope | Speed | Example |
| --- | --- | --- | --- |
| **Unit** | Single function / class | Very fast | \`add(2, 3) === 5\` |
| **Integration** | Modules working together | Medium | API + database |
| **E2E** | Full user flows | Slow | Browser clicks through signup |

The pyramid suggests **many** unit tests, **fewer** integration tests, and only a few E2E tests.

## A simple unit test with Jest
\`\`\`js
// sum.js
export function sum(a, b) {
  return a + b;
}

// sum.test.js
import { sum } from './sum.js';

test('adds two numbers', () => {
  expect(sum(2, 3)).toBe(5);
});

test('handles negatives', () => {
  expect(sum(-1, -2)).toBe(-3);
});
\`\`\`

## Arrange, Act, Assert (AAA)
Structure every test into three sections:

\`\`\`js
test('user signup sets token', () => {
  // Arrange
  const user = { email: 'a@b.com', password: 'x' };
  // Act
  const result = signup(user);
  // Assert
  expect(result.token).toBeDefined();
});
\`\`\`

## E2E with Playwright
\`\`\`js
import { test, expect } from '@playwright/test';

test('user can log in', async ({ page }) => {
  await page.goto('/login');
  await page.fill('[name=email]', 'a@b.com');
  await page.fill('[name=password]', 'secret');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL('/dashboard');
});
\`\`\`

> **Tip:** Aim for fast feedback. Run unit tests on every save, and E2E tests in CI.`,
      category: 'Testing',
      titleHy: 'Թեստավորման հիմունքներ․ Unit, Integration և E2E',
      descriptionHy: 'Գործնական ներածություն ծրագրային թեստավորման մեջ՝ JavaScript-ի օրինակներով, օգտագործելով Jest և Playwright։',
      contentHy: `## Ինչու՞ թեստավորել կոդը

Թեստերը տալիս են **վստահություն**՝ կոդը փոխելու՝ առանց ոչինչ կոտրելու։ Լավ թեստավորված codebase-ն ավելի արագ է պահպանել, ավելի հեշտ է նոր մարդկանց ներառել և ավելի անվտանգ է տեղադրել։

## Թեստավորման բուրգը
| Մակարդակ | Ծավալ | Արագություն | Օրինակ |
| --- | --- | --- | --- |
| **Unit** | Մեկ ֆունկցիա / class | Շատ արագ | \`add(2, 3) === 5\` |
| **Integration** | Մոդուլներ միասին | Միջին | API + տվյալների բազա |
| **E2E** | Ամբողջ օգտատիրոջ flow-ներ | Դանդաղ | Բրաուզերը սեղմում է signup-ի միջով |

Բուրգն առաջարկում է **շատ** unit թեստեր, **ավելի քիչ** integration թեստեր և միայն մի քանի E2E թեստեր։

## Պարզ unit թեստ Jest-ով
\`\`\`js
// sum.js
export function sum(a, b) {
  return a + b;
}

// sum.test.js
import { sum } from './sum.js';

test('գումարում է երկու թիվ', () => {
  expect(sum(2, 3)).toBe(5);
});

test('աշխատում է բացասականների հետ', () => {
  expect(sum(-1, -2)).toBe(-3);
});
\`\`\`

## Arrange, Act, Assert (AAA)
Յուրաքանչյուր թեստ կառուցեք երեք մասից․

\`\`\`js
test('signup-ը սահմանում է token', () => {
  // Arrange
  const user = { email: 'a@b.com', password: 'x' };
  // Act
  const result = signup(user);
  // Assert
  expect(result.token).toBeDefined();
});
\`\`\`

## E2E՝ Playwright-ով
\`\`\`js
import { test, expect } from '@playwright/test';

test('օգտատերը կարող է մուտք գործել', async ({ page }) => {
  await page.goto('/login');
  await page.fill('[name=email]', 'a@b.com');
  await page.fill('[name=password]', 'secret');
  await page.click('button[type=submit]');
  await expect(page).toHaveURL('/dashboard');
});
\`\`\`

> **Հուշում․** Նպատակ դնեք արագ feedback ստանալ։ Unit թեստերը գործարկեք ամեն պահպանման հետ, իսկ E2E թեստերը՝ CI-ում։`,
      categoryHy: 'Testing',
    },
    {
      title: 'REST API Design: Principles and Best Practices',
      description: 'Learn how to design clean, predictable REST APIs with proper HTTP methods, status codes, and resource naming.',
      content: `## What is REST?

**REST** (Representational State Transfer) is an architectural style for APIs that treats everything as a **resource** accessed via HTTP. A good REST API is predictable, stateless, and uses HTTP semantics correctly.

## HTTP methods and their meaning
| Method | Purpose | Example |
| --- | --- | --- |
| \`GET\` | Read data | \`GET /users/42\` |
| \`POST\` | Create new resource | \`POST /users\` |
| \`PUT\` | Full update | \`PUT /users/42\` |
| \`PATCH\` | Partial update | \`PATCH /users/42\` |
| \`DELETE\` | Remove resource | \`DELETE /users/42\` |

## Resource naming: use nouns, not verbs
\`\`\`http
# Bad
GET /getUser?id=42
POST /createUser

# Good
GET /users/42
POST /users
\`\`\`

## Common status codes
| Code | Meaning |
| --- | --- |
| 200 | OK (success) |
| 201 | Created (after POST) |
| 204 | No Content (after DELETE) |
| 400 | Bad Request (invalid input) |
| 401 | Unauthorized |
| 404 | Not Found |
| 500 | Internal Server Error |

## Example: a books API with Express
\`\`\`js
import express from 'express';
const app = express();
app.use(express.json());

app.get('/books', (req, res) => res.json(books));

app.get('/books/:id', (req, res) => {
  const book = books.find(b => b.id === +req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  res.json(book);
});

app.post('/books', (req, res) => {
  const book = { id: Date.now(), ...req.body };
  books.push(book);
  res.status(201).json(book);
});
\`\`\`

## Pagination, filtering, sorting
Use query parameters:
\`\`\`http
GET /books?page=2&limit=20&sort=title&author=tolkien
\`\`\`

> **Tip:** Version your API with a prefix like \`/api/v1/\` so you can evolve without breaking clients.`,
      category: 'Backend',
      titleHy: 'REST API-ի դիզայն․ Սկզբունքներ և լավագույն փորձեր',
      descriptionHy: 'Սովորեք՝ ինչպես դիզայնել մաքուր, կանխատեսելի REST API-ներ՝ ճիշտ HTTP մեթոդներով, status code-երով և ռեսուրսների անվանումներով։',
      contentHy: `## Ի՞նչ է REST-ը

**REST** (Representational State Transfer) API-ների համար ճարտարապետական ոճ է, որը ամեն ինչ դիտարկում է որպես **ռեսուրս**՝ հասանելի HTTP-ով։ Լավ REST API-ն կանխատեսելի է, stateless և ճիշտ է օգտագործում HTTP-ի սեմանտիկան։

## HTTP մեթոդները և իրենց իմաստը
| Մեթոդ | Նպատակ | Օրինակ |
| --- | --- | --- |
| \`GET\` | Տվյալ կարդալ | \`GET /users/42\` |
| \`POST\` | Նոր ռեսուրս ստեղծել | \`POST /users\` |
| \`PUT\` | Ամբողջական թարմացում | \`PUT /users/42\` |
| \`PATCH\` | Մասնակի թարմացում | \`PATCH /users/42\` |
| \`DELETE\` | Ռեսուրս հեռացնել | \`DELETE /users/42\` |

## Ռեսուրսների անվանում․ օգտագործեք գոյականներ, ոչ թե բայեր
\`\`\`http
# Վատ
GET /getUser?id=42
POST /createUser

# Լավ
GET /users/42
POST /users
\`\`\`

## Սովորական status code-եր
| Code | Իմաստ |
| --- | --- |
| 200 | OK (հաջողություն) |
| 201 | Created (POST-ից հետո) |
| 204 | No Content (DELETE-ից հետո) |
| 400 | Bad Request (սխալ մուտք) |
| 401 | Unauthorized |
| 404 | Not Found |
| 500 | Internal Server Error |

## Օրինակ․ books API Express-ով
\`\`\`js
import express from 'express';
const app = express();
app.use(express.json());

app.get('/books', (req, res) => res.json(books));

app.get('/books/:id', (req, res) => {
  const book = books.find(b => b.id === +req.params.id);
  if (!book) return res.status(404).json({ error: 'Not found' });
  res.json(book);
});

app.post('/books', (req, res) => {
  const book = { id: Date.now(), ...req.body };
  books.push(book);
  res.status(201).json(book);
});
\`\`\`

## Pagination, զտում, տեսակավորում
Օգտագործեք query պարամետրեր․
\`\`\`http
GET /books?page=2&limit=20&sort=title&author=tolkien
\`\`\`

> **Հուշում․** Ձեր API-ն տարբերակեք \`/api/v1/\` նախածանցով, որպեսզի կարողանաք զարգանալ՝ առանց clients-ին խախտելու։`,
      categoryHy: 'Backend',
    },
    {
      title: 'Async JavaScript: Callbacks, Promises, and async/await',
      description: 'Master asynchronous JavaScript with a step-by-step tour through callbacks, promises, and modern async/await syntax.',
      content: `## Why async matters

JavaScript is **single-threaded**, but it handles network calls, timers, and file reads without blocking using an **event loop**. Async code lets you wait for slow operations while keeping the UI responsive.

## The old way: callbacks
\`\`\`js
fetchUser(1, (err, user) => {
  if (err) return console.error(err);
  fetchPosts(user.id, (err, posts) => {
    if (err) return console.error(err);
    console.log(posts);
  });
});
\`\`\`

This leads to **callback hell** — nested, hard-to-read code.

## Promises to the rescue
A **Promise** represents a future value that may resolve or reject.

\`\`\`js
fetchUser(1)
  .then(user => fetchPosts(user.id))
  .then(posts => console.log(posts))
  .catch(err => console.error(err));
\`\`\`

## async/await: the cleanest syntax
\`\`\`js
async function loadData() {
  try {
    const user = await fetchUser(1);
    const posts = await fetchPosts(user.id);
    console.log(posts);
  } catch (err) {
    console.error(err);
  }
}
\`\`\`

## Running tasks in parallel
Don't \`await\` sequentially when tasks are independent:

\`\`\`js
// Slow: 2 seconds total
const a = await slowTask();
const b = await slowTask();

// Fast: 1 second total
const [a, b] = await Promise.all([slowTask(), slowTask()]);
\`\`\`

## Comparison
| Approach | Readability | Error handling |
| --- | --- | --- |
| Callbacks | Poor at depth | Manual \`if (err)\` |
| Promises | Better | \`.catch()\` |
| async/await | Best | \`try/catch\` |

> **Tip:** \`async\` functions always return a Promise. You can \`await\` any Promise-returning call.`,
      category: 'JavaScript',
      titleHy: 'Async JavaScript․ Callback-ներ, Promise-ներ և async/await',
      descriptionHy: 'Վարպետացեք ասինխրոն JavaScript-ը՝ քայլ առ քայլ ծանոթանալով callback-ների, promise-ների և ժամանակակից async/await սինտաքսի հետ։',
      contentHy: `## Ինչու՞ է async-ը կարևոր

JavaScript-ը **մեկ թելով** է, բայց այն մշակում է ցանցային կանչեր, timer-ներ և ֆայլերի կարդում՝ առանց արգելափակման՝ օգտագործելով **event loop**։ Async կոդը թույլ է տալիս սպասել դանդաղ գործողությունների՝ պահպանելով UI-ի արձագանքողականությունը։

## Հին եղանակը․ callback-ներ
\`\`\`js
fetchUser(1, (err, user) => {
  if (err) return console.error(err);
  fetchPosts(user.id, (err, posts) => {
    if (err) return console.error(err);
    console.log(posts);
  });
});
\`\`\`

Սա տանում է **callback hell**-ի — ներդրված, դժվար կարդացվող կոդի։

## Promise-ներն օգնության են գալիս
**Promise**-ը ներկայացնում է ապագա արժեք, որը կարող է կատարվել կամ մերժվել։

\`\`\`js
fetchUser(1)
  .then(user => fetchPosts(user.id))
  .then(posts => console.log(posts))
  .catch(err => console.error(err));
\`\`\`

## async/await․ ամենամաքուր սինտաքսը
\`\`\`js
async function loadData() {
  try {
    const user = await fetchUser(1);
    const posts = await fetchPosts(user.id);
    console.log(posts);
  } catch (err) {
    console.error(err);
  }
}
\`\`\`

## Զուգահեռ առաջադրանքներ
Մի \`await\`-եք հաջորդաբար, երբ առաջադրանքները անկախ են․

\`\`\`js
// Դանդաղ․ ընդհանուր 2 վայրկյան
const a = await slowTask();
const b = await slowTask();

// Արագ․ ընդհանուր 1 վայրկյան
const [a, b] = await Promise.all([slowTask(), slowTask()]);
\`\`\`

## Համեմատություն
| Մոտեցում | Ընթերցելիություն | Սխալների մշակում |
| --- | --- | --- |
| Callback-ներ | Վատ խորությամբ | Ձեռքով \`if (err)\` |
| Promise-ներ | Ավելի լավ | \`.catch()\` |
| async/await | Լավագույնը | \`try/catch\` |

> **Հուշում․** \`async\` ֆունկցիաները միշտ վերադարձնում են Promise։ Դուք կարող եք \`await\` անել ցանկացած Promise վերադարձնող կանչ։`,
      categoryHy: 'JavaScript',
    },
    {
      title: 'Object-Oriented Programming: Classes, Inheritance, and SOLID',
      description: 'Understand OOP fundamentals with practical JavaScript examples and an intro to SOLID design principles.',
      content: `## What is OOP?

**Object-Oriented Programming** organizes code around **objects** — bundles of data (properties) and behavior (methods). It's a natural way to model real-world concepts.

## The four pillars
| Pillar | Idea |
| --- | --- |
| **Encapsulation** | Hide internal state; expose a clean interface |
| **Inheritance** | Share behavior from parent to child classes |
| **Polymorphism** | Same method name, different behavior per class |
| **Abstraction** | Show essentials, hide complexity |

## Classes in JavaScript
\`\`\`js
class Animal {
  constructor(name) {
    this.name = name;
  }
  speak() {
    return \`\${this.name} makes a sound.\`;
  }
}

class Dog extends Animal {
  speak() {
    return \`\${this.name} barks.\`;
  }
}

const d = new Dog('Rex');
console.log(d.speak());  // "Rex barks."
\`\`\`

## Encapsulation with private fields
\`\`\`js
class BankAccount {
  #balance = 0;

  deposit(amount) {
    this.#balance += amount;
  }

  getBalance() {
    return this.#balance;
  }
}
\`\`\`

## SOLID in one table
| Letter | Principle | Meaning |
| --- | --- | --- |
| **S** | Single Responsibility | A class should have one reason to change |
| **O** | Open/Closed | Open for extension, closed for modification |
| **L** | Liskov Substitution | Subclasses should be usable in place of parents |
| **I** | Interface Segregation | Many small interfaces beat one big one |
| **D** | Dependency Inversion | Depend on abstractions, not concretions |

## When to use OOP
OOP shines when you model things with **identity** (a user, an order, a vehicle). For pure data transformations, functional patterns may be simpler.

> **Tip:** Prefer **composition over inheritance**. Build up behavior with small, focused objects rather than deep class hierarchies.`,
      category: 'Programming',
      titleHy: 'Օբյեկտ-կողմնորոշված ծրագրավորում․ Class-ներ, Ժառանգում և SOLID',
      descriptionHy: 'Հասկացեք OOP-ի հիմունքները՝ գործնական JavaScript օրինակներով և SOLID դիզայնի սկզբունքների ներածությամբ։',
      contentHy: `## Ի՞նչ է OOP-ն

**Օբյեկտ-կողմնորոշված ծրագրավորումը** կոդը կազմակերպում է **օբյեկտների** շուրջ՝ տվյալների (հատկությունների) և վարքի (մեթոդների) փաթեթների։ Դա իրական աշխարհի հասկացությունները մոդելավորելու բնական ձև է։

## Չորս հիմնասյուները
| Հիմնասյուն | Գաղափար |
| --- | --- |
| **Ինկապսուլյացիա** | Թաքցնել ներքին վիճակը. բացահայտել մաքուր ինտերֆեյս |
| **Ժառանգում** | Բաշխել վարքը ծնող class-ից դուստրին |
| **Պոլիմորֆիզմ** | Նույն մեթոդի անունը, տարբեր վարք ըստ class-ի |
| **Աբստրակցիա** | Ցույց տալ հիմնականը, թաքցնել բարդությունը |

## Class-ներ JavaScript-ում
\`\`\`js
class Animal {
  constructor(name) {
    this.name = name;
  }
  speak() {
    return \`\${this.name} ձայն է հանում։\`;
  }
}

class Dog extends Animal {
  speak() {
    return \`\${this.name} հաչում է։\`;
  }
}

const d = new Dog('Rex');
console.log(d.speak());  // "Rex հաչում է։"
\`\`\`

## Ինկապսուլյացիա private դաշտերով
\`\`\`js
class BankAccount {
  #balance = 0;

  deposit(amount) {
    this.#balance += amount;
  }

  getBalance() {
    return this.#balance;
  }
}
\`\`\`

## SOLID մեկ աղյուսակում
| Տառ | Սկզբունք | Իմաստ |
| --- | --- | --- |
| **S** | Single Responsibility | Class-ն պետք է ունենա փոխվելու մեկ պատճառ |
| **O** | Open/Closed | Բաց է ընդլայնման համար, փակ է փոփոխման համար |
| **L** | Liskov Substitution | Դուստր class-ները պետք է օգտագործելի լինեն ծնողի փոխարեն |
| **I** | Interface Segregation | Շատ փոքր interface-ները ավելի լավն են, քան մեկ մեծը |
| **D** | Dependency Inversion | Կախվել աբստրակցիաներից, ոչ թե կոնկրետ իրականացումներից |

## Երբ օգտագործել OOP
OOP-ն հաջողված է, երբ մոդելավորում ենք **ինքնություն** ունեցող բաներ (օգտատեր, պատվեր, փոխադրամիջոց)։ Մաքուր տվյալների փոխակերպումների համար ֆունկցիոնալ օրինակները կարող են ավելի պարզ լինել։

> **Հուշում․** Նախապատվություն տվեք **կոմպոզիցիային ժառանգման փոխարեն**։ Կառուցեք վարքը փոքր, նպատակադիր օբյեկտներով, ոչ թե խորը class-ի հիերարխիաներով։`,
      categoryHy: 'Programming',
    },
  ];

  const htmlQuizQuestions = [
    {
      id: 1,
      text: 'Which tag defines the largest heading in HTML?',
      text_hy: 'Ո՞ր պիտակն է սահմանում ամենամեծ վերնագիրը HTML-ում։',
      options: ['<h1>', '<heading>', '<head>', '<title>'],
      options_hy: ['<h1>', '<heading>', '<head>', '<title>'],
      correctAnswer: '<h1>',
      explanation: 'The <h1> tag is the highest-level heading element.',
      explanation_hy: '<h1> պիտակը ամենաբարձր մակարդակի վերնագրի տարրն է։',
    },
    {
      id: 2,
      text: 'Which HTML element is used to create a hyperlink?',
      text_hy: 'Ո՞ր HTML տարրն է օգտագործվում հղում ստեղծելու համար։',
      options: ['<link>', '<a>', '<href>', '<url>'],
      options_hy: ['<link>', '<a>', '<href>', '<url>'],
      correctAnswer: '<a>',
      explanation: 'The anchor tag <a> is used to create links.',
      explanation_hy: '<a> anchor պիտակն օգտագործվում է հղումներ ստեղծելու համար։',
    },
    {
      id: 3,
      text: 'Which element is semantic for the main content of a page?',
      text_hy: 'Ո՞ր տարրն է սեմանտիկ էջի հիմնական բովանդակության համար։',
      options: ['<div>', '<main>', '<section>', '<body>'],
      options_hy: ['<div>', '<main>', '<section>', '<body>'],
      correctAnswer: '<main>',
      explanation: '<main> is the semantic tag for the primary page content.',
      explanation_hy: '<main>-ը սեմանտիկ պիտակ է էջի հիմնական բովանդակության համար։',
    },
    {
      id: 4,
      text: 'Which tag is used to insert an image?',
      text_hy: 'Ո՞ր պիտակն է օգտագործվում պատկեր ներդնելու համար։',
      options: ['<img>', '<image>', '<pic>', '<src>'],
      options_hy: ['<img>', '<image>', '<pic>', '<src>'],
      correctAnswer: '<img>',
      explanation: 'The <img> element embeds images in HTML.',
      explanation_hy: '<img> տարրը ներդնում է պատկերներ HTML-ում։',
    },
    {
      id: 5,
      text: 'Where should metadata like charset and title be placed?',
      text_hy: 'Որտե՞ղ պետք է տեղադրվի metadata-ն (charset, title)։',
      options: ['<body>', '<footer>', '<head>', '<main>'],
      options_hy: ['<body>', '<footer>', '<head>', '<main>'],
      correctAnswer: '<head>',
      explanation: 'Metadata belongs inside the <head> section.',
      explanation_hy: 'Metadata-ն տեղադրվում է <head> բաժնում։',
    },
    {
      id: 6,
      text: 'Which attribute provides alternative text for images?',
      text_hy: 'Ո՞ր ատրիբուտն է տրամադրում այլընտրանքային տեքստ պատկերների համար։',
      options: ['title', 'alt', 'href', 'name'],
      options_hy: ['title', 'alt', 'href', 'name'],
      correctAnswer: 'alt',
      explanation: 'The alt attribute improves accessibility and fallback text.',
      explanation_hy: 'alt ատրիբուտը բարելավում է accessibility-ն և ապահովում fallback տեքստ։',
    },
    {
      id: 7,
      text: 'Which element creates a numbered list?',
      text_hy: 'Ո՞ր տարրն է ստեղծում համարակալված ցանկ։',
      options: ['<ul>', '<li>', '<ol>', '<dl>'],
      options_hy: ['<ul>', '<li>', '<ol>', '<dl>'],
      correctAnswer: '<ol>',
      explanation: '<ol> defines an ordered (numbered) list.',
      explanation_hy: '<ol>-ը սահմանում է համարակալված ցանկ։',
    },
    {
      id: 8,
      text: 'Which element is used for user input in a form?',
      text_hy: 'Ո՞ր տարրն է օգտագործվում ձևի մեջ օգտատիրոջ մուտքի համար։',
      options: ['<formfield>', '<input>', '<data>', '<entry>'],
      options_hy: ['<formfield>', '<input>', '<data>', '<entry>'],
      correctAnswer: '<input>',
      explanation: '<input> is the standard form control element.',
      explanation_hy: '<input>-ը ձևի ստանդարտ տարրն է մուտքի համար։',
    },
    {
      id: 9,
      text: 'Which semantic element usually wraps top navigation links?',
      text_hy: 'Ո՞ր սեմանտիկ տարրն է սովորաբար պարունակում նավիգացիայի հղումները։',
      options: ['<aside>', '<nav>', '<section>', '<article>'],
      options_hy: ['<aside>', '<nav>', '<section>', '<article>'],
      correctAnswer: '<nav>',
      explanation: '<nav> is intended for navigation links.',
      explanation_hy: '<nav>-ը նախատեսված է նավիգացիայի հղումների համար։',
    },
    {
      id: 10,
      text: 'Which declaration tells the browser to use HTML5?',
      text_hy: 'Ո՞ր հայտարարությունն է ասում բրաուզերին օգտագործել HTML5։',
      options: ['<!DOCTYPE html>', '<!HTML5>', '<doctype html5>', '<meta html5>'],
      options_hy: ['<!DOCTYPE html>', '<!HTML5>', '<doctype html5>', '<meta html5>'],
      correctAnswer: '<!DOCTYPE html>',
      explanation: 'The HTML5 doctype is <!DOCTYPE html>.',
      explanation_hy: 'HTML5-ի doctype-ը <!DOCTYPE html>-ն է։',
    },
  ];
  const cssQuizQuestions = [
    {
      id: 1,
      text: 'What does CSS stand for?',
      text_hy: 'Ինչպե՞ս է վերծանվում CSS-ը։',
      options: ['Cascading Style Sheets', 'Computer Style Syntax', 'Creative Styling System', 'Colorful Style Sheets'],
      options_hy: ['Cascading Style Sheets', 'Computer Style Syntax', 'Creative Styling System', 'Colorful Style Sheets'],
      correctAnswer: 'Cascading Style Sheets',
      explanation: 'CSS stands for Cascading Style Sheets.',
      explanation_hy: 'CSS-ը վերծանվում է որպես Cascading Style Sheets։',
    },
    {
      id: 2,
      text: 'Which selector targets an element with class="card"?',
      text_hy: 'Ո՞ր ընտրիչն է թիրախավորում class="card" ունեցող տարրը։',
      options: ['#card', '.card', 'card', '*card'],
      options_hy: ['#card', '.card', 'card', '*card'],
      correctAnswer: '.card',
      explanation: 'A dot (.) selector targets classes.',
      explanation_hy: 'Կետ (.) ընտրիչը թիրախավորում է class-երը։',
    },
    {
      id: 3,
      text: 'Which selector targets an element with id="main"?',
      text_hy: 'Ո՞ր ընտրիչն է թիրախավորում id="main" ունեցող տարրը։',
      options: ['.main', 'main', '#main', '*main'],
      options_hy: ['.main', 'main', '#main', '*main'],
      correctAnswer: '#main',
      explanation: 'A hash (#) selector targets ids.',
      explanation_hy: 'Hash (#) ընտրիչը թիրախավորում է id-ները։',
    },
    {
      id: 4,
      text: 'Which box model layer is outside the border?',
      text_hy: 'Ո՞ր box model շերտն է գտնվում border-ից դուրս։',
      options: ['Padding', 'Content', 'Margin', 'Outline'],
      options_hy: ['Padding', 'Content', 'Margin', 'Outline'],
      correctAnswer: 'Margin',
      explanation: 'Margin is the outermost spacing outside the border.',
      explanation_hy: 'Margin-ը ամենաարտաքին տարածությունն է՝ border-ից դուրս։',
    },
    {
      id: 5,
      text: 'What property changes text color?',
      text_hy: 'Ո՞ր հատկությունն է փոխում տեքստի գույնը։',
      options: ['font-color', 'text-style', 'color', 'foreground'],
      options_hy: ['font-color', 'text-style', 'color', 'foreground'],
      correctAnswer: 'color',
      explanation: 'The color property sets text color.',
      explanation_hy: 'color հատկությունը սահմանում է տեքստի գույնը։',
    },
    {
      id: 6,
      text: 'Which display mode is commonly used for one-dimensional layout?',
      text_hy: 'Ո՞ր display ռեժիմն է օգտագործվում մեկ չափանի դասավորության համար։',
      options: ['grid', 'flex', 'inline-block', 'table'],
      options_hy: ['grid', 'flex', 'inline-block', 'table'],
      correctAnswer: 'flex',
      explanation: 'Flexbox is optimized for one-dimensional layouts.',
      explanation_hy: 'Flexbox-ը օպտիմիզացված է մեկ չափանի դասավորությունների համար։',
    },
    {
      id: 7,
      text: 'Which layout system is best for two-dimensional rows and columns?',
      text_hy: 'Ո՞ր դասավորության համակարգն է լավագույնը երկչափ տողերի ու սյունակների համար։',
      options: ['float', 'position', 'grid', 'flex'],
      options_hy: ['float', 'position', 'grid', 'flex'],
      correctAnswer: 'grid',
      explanation: 'CSS Grid is designed for two-dimensional layout control.',
      explanation_hy: 'CSS Grid-ը նախատեսված է երկչափ դասավորության վերահսկման համար։',
    },
    {
      id: 8,
      text: 'Which property adds space inside an element border?',
      text_hy: 'Ո՞ր հատկությունն է ավելացնում տարածություն տարրի border-ի ներսում։',
      options: ['margin', 'padding', 'spacing', 'gap'],
      options_hy: ['margin', 'padding', 'spacing', 'gap'],
      correctAnswer: 'padding',
      explanation: 'Padding is the internal space between content and border.',
      explanation_hy: 'Padding-ը content-ի և border-ի միջև ներքին տարածությունն է։',
    },
    {
      id: 9,
      text: 'Which unit is relative to the root font size?',
      text_hy: 'Ո՞ր միավորն է հարաբերական root font size-ին։',
      options: ['px', 'em', 'rem', '%'],
      options_hy: ['px', 'em', 'rem', '%'],
      correctAnswer: 'rem',
      explanation: 'rem units are based on the root element font size.',
      explanation_hy: 'rem միավորները հիմնված են root տարրի font size-ի վրա։',
    },
    {
      id: 10,
      text: 'What is commonly used to apply different styles on smaller screens?',
      text_hy: 'Ի՞նչ է սովորաբար օգտագործվում փոքր էկրաններին տարբեր ոճեր կիրառելու համար։',
      options: ['keyframes', 'media queries', 'variables', 'calc()'],
      options_hy: ['keyframes', 'media queries', 'variables', 'calc()'],
      correctAnswer: 'media queries',
      explanation: 'Media queries allow responsive styling by screen size or conditions.',
      explanation_hy: 'Media queries-ը թույլ է տալիս responsive ոճավորում ըստ էկրանի չափի կամ պայմանների։',
    },
  ];
  const jsQuizQuestions = [
    {
      id: 1,
      text: 'What is JavaScript primarily used for in web pages?',
      text_hy: 'Հիմնականում ինչի՞ համար է օգտագործվում JavaScript-ը վեբ էջերում։',
      options: ['Creating database tables', 'Adding interactivity', 'Compiling CSS', 'Managing DNS records'],
      options_hy: ['Տվյալների բազայի աղյուսակների ստեղծում', 'Ինտերակտիվության ավելացում', 'CSS-ի կոմպիլում', 'DNS գրառումների կառավարում'],
      correctAnswer: 'Adding interactivity',
      explanation: 'JavaScript makes web pages interactive and dynamic.',
      explanation_hy: 'JavaScript-ը վեբ էջերը դարձնում է ինտերակտիվ և դինամիկ։',
    },
    {
      id: 2,
      text: 'Which keyword declares a block-scoped variable?',
      text_hy: 'Ո՞ր բանալի բառն է հայտարարում block-scoped փոփոխական։',
      options: ['var', 'const', 'let', 'define'],
      options_hy: ['var', 'const', 'let', 'define'],
      correctAnswer: 'let',
      explanation: '`let` creates a block-scoped variable.',
      explanation_hy: '`let`-ը ստեղծում է block-scoped փոփոխական։',
    },
    {
      id: 3,
      text: 'Which method prints output to the browser console?',
      text_hy: 'Ո՞ր մեթոդն է արտածում տեքստ բրաուզերի console-ին։',
      options: ['print()', 'console.log()', 'echo()', 'log.console()'],
      options_hy: ['print()', 'console.log()', 'echo()', 'log.console()'],
      correctAnswer: 'console.log()',
      explanation: '`console.log()` is the standard way to log to the console.',
      explanation_hy: '`console.log()`-ը console-ում գրանցման ստանդարտ եղանակն է։',
    },
    {
      id: 4,
      text: 'What does API stand for?',
      text_hy: 'Ինչպե՞ս է վերծանվում API-ն։',
      options: ['Advanced Program Interface', 'Application Programming Interface', 'Applied Protocol Integration', 'Application Process Instance'],
      options_hy: ['Advanced Program Interface', 'Application Programming Interface', 'Applied Protocol Integration', 'Application Process Instance'],
      correctAnswer: 'Application Programming Interface',
      explanation: 'API stands for Application Programming Interface.',
      explanation_hy: 'API-ն վերծանվում է Application Programming Interface։',
    },
    {
      id: 5,
      text: 'Which value type is NOT primitive in JavaScript?',
      text_hy: 'Ո՞ր տիպը NՈՒՅՆԱՏԵՍԱԿ չէ JavaScript-ում (primitive չէ)։',
      options: ['string', 'number', 'object', 'boolean'],
      options_hy: ['string', 'number', 'object', 'boolean'],
      correctAnswer: 'object',
      explanation: 'Objects are reference types, not primitive values.',
      explanation_hy: 'Object-ները reference տիպեր են, ոչ primitive արժեքներ։',
    },
    {
      id: 6,
      text: 'Which operator checks both value and type equality?',
      text_hy: 'Ո՞ր օպերատորն է ստուգում և՛ արժեքի, և՛ տիպի հավասարությունը։',
      options: ['==', '!=', '===', '='],
      options_hy: ['==', '!=', '===', '='],
      correctAnswer: '===',
      explanation: '`===` compares both type and value.',
      explanation_hy: '`===`-ը համեմատում է և՛ տիպը, և՛ արժեքը։',
    },
    {
      id: 7,
      text: 'What will `typeof null` return?',
      text_hy: 'Ի՞նչ կվերադարձնի `typeof null`-ը։',
      options: ['null', 'object', 'undefined', 'boolean'],
      options_hy: ['null', 'object', 'undefined', 'boolean'],
      correctAnswer: 'object',
      explanation: 'Due to a historical quirk, `typeof null` returns "object".',
      explanation_hy: 'Պատմական առանձնահատկության պատճառով `typeof null`-ը վերադարձնում է "object"։',
    },
    {
      id: 8,
      text: 'Which function converts JSON text into a JavaScript object?',
      text_hy: 'Ո՞ր ֆունկցիան է JSON տեքստը վերածում JavaScript-ի object-ի։',
      options: ['JSON.stringify()', 'JSON.parse()', 'JSON.object()', 'JSON.decode()'],
      options_hy: ['JSON.stringify()', 'JSON.parse()', 'JSON.object()', 'JSON.decode()'],
      correctAnswer: 'JSON.parse()',
      explanation: '`JSON.parse()` turns JSON text into a JavaScript value.',
      explanation_hy: '`JSON.parse()`-ը JSON տեքստը վերածում է JavaScript-ի արժեքի։',
    },
    {
      id: 9,
      text: 'Which array method creates a new array by transforming each element?',
      text_hy: 'Ո՞ր array մեթոդն է ստեղծում նոր array՝ յուրաքանչյուր տարր փոխակերպելով։',
      options: ['forEach', 'filter', 'map', 'reduceRight'],
      options_hy: ['forEach', 'filter', 'map', 'reduceRight'],
      correctAnswer: 'map',
      explanation: '`map` returns a new array with transformed elements.',
      explanation_hy: '`map`-ը վերադարձնում է նոր array՝ փոխակերպված տարրերով։',
    },
    {
      id: 10,
      text: 'Where can JavaScript run besides the browser?',
      text_hy: 'Բացի բրաուզերից որտեղ կարող է աշխատել JavaScript-ը։',
      options: ['Only in CSS preprocessors', 'Only in SQL servers', 'On servers like Node.js', 'Only in HTML editors'],
      options_hy: ['Միայն CSS preprocessor-ներում', 'Միայն SQL սերվերներում', 'Node.js-ի նման սերվերների վրա', 'Միայն HTML խմբագրիչներում'],
      correctAnswer: 'On servers like Node.js',
      explanation: 'JavaScript can run on servers using runtimes such as Node.js.',
      explanation_hy: 'JavaScript-ը կարող է գործարկվել սերվերների վրա Node.js-ի նման runtime-ների միջոցով։',
    },
  ];
  const reactQuizQuestions = [
    {
      id: 1,
      text: 'What is React mainly used for?',
      text_hy: 'Հիմնականում ինչի՞ համար է օգտագործվում React-ը։',
      options: ['Database management', 'Building user interfaces', 'Server configuration', 'Styling with CSS only'],
      options_hy: ['Տվյալների բազայի կառավարում', 'Օգտատիրոջ ինտերֆեյսների ստեղծում', 'Սերվերի կարգավորում', 'Միայն CSS ոճավորում'],
      correctAnswer: 'Building user interfaces',
      explanation: 'React is primarily used to build interactive user interfaces.',
      explanation_hy: 'React-ը հիմնականում օգտագործվում է ինտերակտիվ օգտատիրոջ ինտերֆեյսներ կառուցելու համար։',
    },
    {
      id: 2,
      text: 'What is a React component?',
      text_hy: 'Ի՞նչ է React կոմպոնենտը։',
      options: ['A database table', 'A reusable piece of UI', 'A CSS framework', 'A browser extension'],
      options_hy: ['Տվյալների բազայի աղյուսակ', 'UI-ի վերաօգտագործելի մաս', 'CSS ֆրեյմվորկ', 'Բրաուզերի ընդլայնում'],
      correctAnswer: 'A reusable piece of UI',
      explanation: 'Components are reusable building blocks for UI in React.',
      explanation_hy: 'Կոմպոնենտները React-ում UI-ի վերաօգտագործելի շինարարական բլոկներ են։',
    },
    {
      id: 3,
      text: 'How do you pass data from a parent component to a child component?',
      text_hy: 'Ինչպե՞ս են տվյալները փոխանցվում ծնող կոմպոնենտից դուստր կոմպոնենտին։',
      options: ['Using state', 'Using props', 'Using Redux only', 'Using localStorage'],
      options_hy: ['State-ի միջոցով', 'Props-ի միջոցով', 'Միայն Redux-ի միջոցով', 'localStorage-ի միջոցով'],
      correctAnswer: 'Using props',
      explanation: 'Props are used to pass data from parent components to child components.',
      explanation_hy: 'Props-ը օգտագործվում է ծնող կոմպոնենտներից տվյալները դուստր կոմպոնենտներին փոխանցելու համար։',
    },
    {
      id: 4,
      text: 'Which hook is commonly used to manage local component state?',
      text_hy: 'Ո՞ր hook-ն է սովորաբար օգտագործվում կոմպոնենտի լոկալ state-ը կառավարելու համար։',
      options: ['useEffect', 'useMemo', 'useState', 'useContext'],
      options_hy: ['useEffect', 'useMemo', 'useState', 'useContext'],
      correctAnswer: 'useState',
      explanation: 'useState provides local state and a setter function in function components.',
      explanation_hy: 'useState-ը ապահովում է լոկալ state և setter ֆունկցիա ֆունկցիոնալ կոմպոնենտներում։',
    },
    {
      id: 5,
      text: 'What happens when state changes in a React component?',
      text_hy: 'Ի՞նչ է տեղի ունենում, երբ React կոմպոնենտում state-ը փոխվում է։',
      options: ['The page always fully reloads', 'The component re-renders', 'The app crashes', 'Nothing happens'],
      options_hy: ['Էջը միշտ ամբողջությամբ վերաբեռնվում է', 'Կոմպոնենտը վերարտաբերվում է', 'Հավելվածը խափանվում է', 'Ոչինչ չի պատահում'],
      correctAnswer: 'The component re-renders',
      explanation: 'State updates trigger a re-render so UI reflects the latest data.',
      explanation_hy: 'State-ի թարմացումները վերարտաբերում են առաջացնում, որպեսզի UI-ն արտացոլի վերջին տվյալները։',
    },
    {
      id: 6,
      text: 'Which hook is used for side effects like fetching data?',
      text_hy: 'Ո՞ր hook-ն է օգտագործվում կողմնակի էֆեկտների համար, օրինակ՝ տվյալների բեռնման։',
      options: ['useRef', 'useState', 'useEffect', 'useReducer'],
      options_hy: ['useRef', 'useState', 'useEffect', 'useReducer'],
      correctAnswer: 'useEffect',
      explanation: 'useEffect is intended for side effects such as data fetching and subscriptions.',
      explanation_hy: 'useEffect-ը նախատեսված է կողմնակի էֆեկտների համար, ինչպիսիք են տվյալների բեռնումը և բաժանորդագրությունները։',
    },
    {
      id: 7,
      text: 'In a list rendered with `.map()`, what should each item include?',
      text_hy: '`.map()`-ով արտաբերված ցուցակում ի՞նչ պետք է ներառի յուրաքանչյուր տարր։',
      options: ['A unique `key` prop', 'An inline style', 'A class named item', 'A separate file'],
      options_hy: ['Ունիկալ `key` prop', 'Inline ոճ', '«item» անունով class', 'Առանձին ֆայլ'],
      correctAnswer: 'A unique `key` prop',
      explanation: 'React uses keys to efficiently track and update list items.',
      explanation_hy: 'React-ը օգտագործում է key-երը ցուցակի տարրերը արդյունավետ հետևելու և թարմացնելու համար։',
    },
    {
      id: 8,
      text: 'What does JSX allow you to do?',
      text_hy: 'Ի՞նչ է թույլ տալիս անել JSX-ը։',
      options: ['Write SQL inside JavaScript', 'Write HTML-like syntax in JavaScript', 'Run backend code in CSS', 'Replace JavaScript entirely'],
      options_hy: ['Գրել SQL JavaScript-ի ներսում', 'Գրել HTML-ի նման սինտաքս JavaScript-ում', 'Կատարել backend կոդ CSS-ում', 'Ամբողջությամբ փոխարինել JavaScript-ին'],
      correctAnswer: 'Write HTML-like syntax in JavaScript',
      explanation: 'JSX is a syntax extension that lets you write UI markup in JavaScript files.',
      explanation_hy: 'JSX-ը սինտաքսի ընդլայնում է, որը թույլ է տալիս գրել UI markup JavaScript ֆայլերում։',
    },
    {
      id: 9,
      text: 'How should component props be treated inside a child component?',
      text_hy: 'Ինչպե՞ս պետք է վերաբերվել կոմպոնենտի props-ին դուստր կոմպոնենտի ներսում։',
      options: ['As mutable values', 'As read-only values', 'As async functions only', 'As global variables'],
      options_hy: ['Որպես փոփոխելի արժեքներ', 'Որպես միայն կարդալու արժեքներ', 'Միայն որպես ասինխրոն ֆունկցիաներ', 'Որպես գլոբալ փոփոխականներ'],
      correctAnswer: 'As read-only values',
      explanation: 'Props are read-only; children should not mutate them directly.',
      explanation_hy: 'Props-ը միայն կարդալու է. դուստրերը չպետք է ուղղակի փոփոխեն այն։',
    },
    {
      id: 10,
      text: 'Which statement best describes React rendering?',
      text_hy: 'Ո՞ր պնդումն է լավագույնս նկարագրում React-ի արտաբերումը։',
      options: ['React updates only changed parts of the UI', 'React redraws the full browser window', 'React edits CSS files directly', 'React compiles SQL queries'],
      options_hy: ['React-ը թարմացնում է միայն UI-ի փոփոխված մասերը', 'React-ը վերագծում է ամբողջ բրաուզերի պատուհանը', 'React-ը ուղղակի խմբագրում է CSS ֆայլերը', 'React-ը կոմպիլում է SQL հարցումներ'],
      correctAnswer: 'React updates only changed parts of the UI',
      explanation: 'React compares UI trees and updates only necessary parts efficiently.',
      explanation_hy: 'React-ը համեմատում է UI ծառերը և արդյունավետորեն թարմացնում է միայն անհրաժեշտ մասերը։',
    },
  ];
  const viteQuizQuestions = [
    {
      id: 1,
      text: 'What is Vite mainly known for in development?',
      text_hy: 'Ինչո՞վ է Vite-ը հիմնականում հայտնի զարգացման ընթացքում։',
      options: ['Fast startup and HMR', 'Built-in database ORM', 'Server-side rendering only', 'Replacing JavaScript'],
      options_hy: ['Արագ գործարկում և HMR', 'Ներկառուցված տվյալների բազայի ORM', 'Միայն սերվերային արտաբերում', 'JavaScript-ի փոխարինում'],
      correctAnswer: 'Fast startup and HMR',
      explanation: 'Vite is best known for very fast dev startup and hot module replacement.',
      explanation_hy: 'Vite-ը առավել հայտնի է շատ արագ dev գործարկմամբ և hot module replacement-ով։',
    },
    {
      id: 2,
      text: 'Which command is commonly used to create a new Vite project?',
      text_hy: 'Ո՞ր հրամանն է սովորաբար օգտագործվում նոր Vite նախագիծ ստեղծելու համար։',
      options: ['npm create vite@latest', 'npm init vite-app', 'vite create app', 'npx react-create'],
      options_hy: ['npm create vite@latest', 'npm init vite-app', 'vite create app', 'npx react-create'],
      correctAnswer: 'npm create vite@latest',
      explanation: '`npm create vite@latest` scaffolds a new Vite project.',
      explanation_hy: '`npm create vite@latest` հրամանը ստեղծում է նոր Vite նախագիծ։',
    },
    {
      id: 3,
      text: 'What command starts the Vite development server?',
      text_hy: 'Ո՞ր հրամանը գործարկում է Vite զարգացման սերվերը։',
      options: ['npm run dev', 'npm run start', 'vite build', 'npm run serve'],
      options_hy: ['npm run dev', 'npm run start', 'vite build', 'npm run serve'],
      correctAnswer: 'npm run dev',
      explanation: 'In a typical Vite project, `npm run dev` starts the local dev server.',
      explanation_hy: 'Սովորական Vite նախագծում `npm run dev`-ը գործարկում է լոկալ dev սերվերը։',
    },
    {
      id: 4,
      text: 'Where is Vite configuration commonly defined?',
      text_hy: 'Որտե՞ղ է սովորաբար սահմանվում Vite-ի կարգավորումը։',
      options: ['vite.config.js', 'webpack.config.js', 'package.vite.json', 'config/vite.tsx'],
      options_hy: ['vite.config.js', 'webpack.config.js', 'package.vite.json', 'config/vite.tsx'],
      correctAnswer: 'vite.config.js',
      explanation: 'Vite settings are usually placed in `vite.config.js` (or .ts).',
      explanation_hy: 'Vite-ի կարգավորումները սովորաբար տեղադրվում են `vite.config.js`-ում (կամ .ts):',
    },
    {
      id: 5,
      text: 'What folder usually contains production build output in Vite?',
      text_hy: 'Ո՞ր թղթապանակը սովորաբար պարունակում է Vite-ի production build-ի արդյունքը։',
      options: ['dist', 'build', 'public', 'output'],
      options_hy: ['dist', 'build', 'public', 'output'],
      correctAnswer: 'dist',
      explanation: 'By default, Vite writes production assets to the `dist` directory.',
      explanation_hy: 'Լռելյայն Vite-ը production ասետերը գրում է `dist` գրացուցակում։',
    },
    {
      id: 6,
      text: 'Vite development mode serves files primarily using what browser feature?',
      text_hy: 'Vite-ի զարգացման ռեժիմը ֆայլերը հիմնականում ծառայեցնում է բրաուզերի ո՞ր հատկության միջոցով։',
      options: ['Native ES modules', 'IFrames', 'WebSockets only', 'Service workers only'],
      options_hy: ['Բնիկ ES մոդուլներ', 'IFrame-եր', 'Միայն WebSocket-եր', 'Միայն Service worker-եր'],
      correctAnswer: 'Native ES modules',
      explanation: 'Vite leverages native ESM in browsers for fast development.',
      explanation_hy: 'Vite-ը օգտագործում է բրաուզերների բնիկ ESM-ը արագ զարգացման համար։',
    },
    {
      id: 7,
      text: 'What does HMR stand for?',
      text_hy: 'Ինչպե՞ս է վերծանվում HMR-ը։',
      options: ['Hot Module Replacement', 'High Memory Rendering', 'Hyper Markup Reload', 'Host Module Router'],
      options_hy: ['Hot Module Replacement', 'High Memory Rendering', 'Hyper Markup Reload', 'Host Module Router'],
      correctAnswer: 'Hot Module Replacement',
      explanation: 'HMR updates changed modules without reloading the entire page.',
      explanation_hy: 'HMR-ը թարմացնում է փոփոխված մոդուլները առանց ամբողջ էջը վերաբեռնելու։',
    },
    {
      id: 8,
      text: 'Which command creates an optimized production bundle with Vite?',
      text_hy: 'Ո՞ր հրամանը Vite-ով ստեղծում է օպտիմիզացված production bundle։',
      options: ['npm run build', 'npm run prod', 'vite dev', 'npm run optimize'],
      options_hy: ['npm run build', 'npm run prod', 'vite dev', 'npm run optimize'],
      correctAnswer: 'npm run build',
      explanation: '`npm run build` runs Vite production build.',
      explanation_hy: '`npm run build`-ը գործարկում է Vite-ի production build-ը։',
    },
    {
      id: 9,
      text: 'Which tool does Vite use by default for production bundling?',
      text_hy: 'Production bundle-ի համար լռելյայն ո՞ր գործիքն է օգտագործում Vite-ը։',
      options: ['Rollup', 'Gulp', 'Babel CLI', 'Parcel v1'],
      options_hy: ['Rollup', 'Gulp', 'Babel CLI', 'Parcel v1'],
      correctAnswer: 'Rollup',
      explanation: 'Vite uses Rollup for production builds by default.',
      explanation_hy: 'Production build-երի համար Vite-ը լռելյայն օգտագործում է Rollup-ը։',
    },
    {
      id: 10,
      text: 'Which directory in a Vite app typically holds static assets served as-is?',
      text_hy: 'Vite հավելվածում ո՞ր գրացուցակն է սովորաբար պահում ստատիկ ասետերը, որոնք ծառայեցվում են անփոփոխ։',
      options: ['public', 'src', 'dist', 'node_modules'],
      options_hy: ['public', 'src', 'dist', 'node_modules'],
      correctAnswer: 'public',
      explanation: 'Files in `public` are copied and served as static assets.',
      explanation_hy: '`public`-ի ֆայլերը պատճենվում և ծառայեցվում են որպես ստատիկ ասետեր։',
    },
  ];
  const pythonQuizQuestions = [
    {
      id: 1,
      text: 'What is the correct way to print text in Python?',
      text_hy: 'Ո՞րն է Python-ում տեքստ տպելու ճիշտ եղանակը։',
      options: ['echo("Hi")', 'print("Hi")', 'console.log("Hi")', 'printf("Hi")'],
      options_hy: ['echo("Hi")', 'print("Hi")', 'console.log("Hi")', 'printf("Hi")'],
      correctAnswer: 'print("Hi")',
      explanation: 'Python uses the print() function for console output.',
      explanation_hy: 'Python-ը կոնսոլի ելքի համար օգտագործում է print() ֆունկցիան։',
    },
    {
      id: 2,
      text: 'Which symbol starts a comment in Python?',
      text_hy: 'Ո՞ր նշանով է սկսվում մեկնաբանությունը Python-ում։',
      options: ['//', '<!--', '#', '/*'],
      options_hy: ['//', '<!--', '#', '/*'],
      correctAnswer: '#',
      explanation: 'Single-line comments in Python start with #.',
      explanation_hy: 'Python-ում մեկ տողանոց մեկնաբանությունները սկսվում են #-ով։',
    },
    {
      id: 3,
      text: 'Which data type represents True/False values?',
      text_hy: 'Ո՞ր տվյալների տիպն է ներկայացնում True/False արժեքներ։',
      options: ['int', 'str', 'bool', 'list'],
      options_hy: ['int', 'str', 'bool', 'list'],
      correctAnswer: 'bool',
      explanation: 'The bool type stores True and False values.',
      explanation_hy: 'bool տիպը պահում է True և False արժեքներ։',
    },
    {
      id: 4,
      text: 'Which of these creates a list in Python?',
      text_hy: 'Սրանցից ո՞րն է ստեղծում ցուցակ Python-ում։',
      options: ['(1, 2, 3)', '{1, 2, 3}', '[1, 2, 3]', '<1, 2, 3>'],
      options_hy: ['(1, 2, 3)', '{1, 2, 3}', '[1, 2, 3]', '<1, 2, 3>'],
      correctAnswer: '[1, 2, 3]',
      explanation: 'Lists use square brackets.',
      explanation_hy: 'Ցուցակները օգտագործում են քառակուսի փակագծեր։',
    },
    {
      id: 5,
      text: 'What is the correct keyword to define a function?',
      text_hy: 'Ո՞րն է ֆունկցիա սահմանելու ճիշտ բանալի բառը։',
      options: ['function', 'fn', 'def', 'lambda'],
      options_hy: ['function', 'fn', 'def', 'lambda'],
      correctAnswer: 'def',
      explanation: 'Functions are defined with the def keyword.',
      explanation_hy: 'Ֆունկցիաները սահմանվում են def բանալի բառով։',
    },
    {
      id: 6,
      text: 'Which statement is used for conditional branching?',
      text_hy: 'Ո՞ր օպերատորն է օգտագործվում պայմանական ճյուղավորման համար։',
      options: ['switch', 'if', 'case', 'when'],
      options_hy: ['switch', 'if', 'case', 'when'],
      correctAnswer: 'if',
      explanation: 'Python uses if/elif/else for conditionals.',
      explanation_hy: 'Python-ը պայմանների համար օգտագործում է if/elif/else։',
    },
    {
      id: 7,
      text: 'What is the result type of 7 / 2 in Python 3?',
      text_hy: 'Ո՞րն է 7 / 2 արտահայտության արդյունքի տիպը Python 3-ում։',
      options: ['int', 'float', 'str', 'bool'],
      options_hy: ['int', 'float', 'str', 'bool'],
      correctAnswer: 'float',
      explanation: 'The / operator returns a float in Python 3.',
      explanation_hy: '/ օպերատորը Python 3-ում վերադարձնում է float։',
    },
    {
      id: 8,
      text: 'Which loop iterates over items in a sequence?',
      text_hy: 'Ո՞ր ցիկլն է կրկնվում հաջորդականության տարրերի վրայով։',
      options: ['repeat', 'loop', 'for', 'iterate'],
      options_hy: ['repeat', 'loop', 'for', 'iterate'],
      correctAnswer: 'for',
      explanation: 'The for loop is used to iterate through sequences.',
      explanation_hy: 'for ցիկլը օգտագործվում է հաջորդականություններով քայլելու համար։',
    },
    {
      id: 9,
      text: 'How do you access a value by key in a dictionary named d?',
      text_hy: 'Ինչպե՞ս է d անունով բառարանից արժեքը ստանում բանալիով։',
      options: ['d.key', 'd(key)', 'd[key]', 'key[d]'],
      options_hy: ['d.key', 'd(key)', 'd[key]', 'key[d]'],
      correctAnswer: 'd[key]',
      explanation: 'Dictionary values are accessed using square brackets and a key.',
      explanation_hy: 'Բառարանի արժեքներին հասանելի են դառնում քառակուսի փակագծերի և բանալու միջոցով։',
    },
    {
      id: 10,
      text: 'Which keyword is used to import a module?',
      text_hy: 'Ո՞ր բանալի բառն է օգտագործվում մոդուլ ներմուծելու համար։',
      options: ['require', 'using', 'include', 'import'],
      options_hy: ['require', 'using', 'include', 'import'],
      correctAnswer: 'import',
      explanation: 'Modules are loaded using the import keyword.',
      explanation_hy: 'Մոդուլները բեռնվում են import բանալի բառով։',
    },
  ];
  const cppQuizQuestions = [
    {
      id: 1,
      text: 'What file extension is most commonly used for C++ source files?',
      text_hy: 'Ո՞ր ֆայլի ընդլայնումն է ամենից հաճախ օգտագործվում C++ աղբյուրի ֆայլերի համար։',
      options: ['.py', '.cpp', '.js', '.sql'],
      options_hy: ['.py', '.cpp', '.js', '.sql'],
      correctAnswer: '.cpp',
      explanation: '.cpp is a common extension for C++ source files.',
      explanation_hy: '.cpp-ն սովորական ընդլայնում է C++ աղբյուր ֆայլերի համար։',
    },
    {
      id: 2,
      text: 'Which operator is commonly used to print output to the console in C++?',
      text_hy: 'C++-ում ո՞ր օպերատորն է սովորաբար օգտագործվում կոնսոլ ելք տպելու համար։',
      options: ['<<', '=>', '->', '??'],
      options_hy: ['<<', '=>', '->', '??'],
      correctAnswer: '<<',
      explanation: 'C++ uses stream insertion with std::cout and << for output.',
      explanation_hy: 'C++-ն ելքի համար օգտագործում է stream insertion՝ std::cout-ով և <<-ով։',
    },
    {
      id: 3,
      text: 'Which header is commonly included for input/output streams?',
      text_hy: 'Ո՞ր header-ն է սովորաբար ներառվում մուտք/ելք հոսքերի համար։',
      options: ['<stdio.h>', '<iostream>', '<vector.h>', '<io>'],
      options_hy: ['<stdio.h>', '<iostream>', '<vector.h>', '<io>'],
      correctAnswer: '<iostream>',
      explanation: '<iostream> provides std::cout and std::cin.',
      explanation_hy: '<iostream>-ը տալիս է std::cout և std::cin։',
    },
    {
      id: 4,
      text: 'Which keyword defines a class in C++?',
      text_hy: 'Ո՞ր բանալի բառով է C++-ում սահմանվում class-ը։',
      options: ['object', 'class', 'structural', 'type'],
      options_hy: ['object', 'class', 'structural', 'type'],
      correctAnswer: 'class',
      explanation: 'The class keyword defines a class type.',
      explanation_hy: 'class բանալի բառը սահմանում է class տիպ։',
    },
    {
      id: 5,
      text: 'What is RAII mainly used for in C++?',
      text_hy: 'Ինչի՞ համար է հիմնականում օգտագործվում RAII-ն C++-ում։',
      options: ['Runtime animation', 'Resource management', 'Async networking', 'Binary serialization'],
      options_hy: ['Կատարողական անիմացիա', 'Ռեսուրսների կառավարում', 'Ասինխրոն ցանց', 'Երկուական սերիալիզացիա'],
      correctAnswer: 'Resource management',
      explanation: 'RAII ties resource lifetime to object lifetime for safer cleanup.',
      explanation_hy: 'RAII-ն կապում է ռեսուրսի կյանքի տևողությունը օբյեկտի կյանքի տևողության հետ՝ ավելի անվտանգ մաքրման համար։',
    },
    {
      id: 6,
      text: 'Which container is a dynamic array in the C++ standard library?',
      text_hy: 'C++-ի ստանդարտ գրադարանում ո՞ր կոնտեյներն է դինամիկ զանգված։',
      options: ['std::map', 'std::vector', 'std::queue', 'std::set'],
      options_hy: ['std::map', 'std::vector', 'std::queue', 'std::set'],
      correctAnswer: 'std::vector',
      explanation: 'std::vector stores elements in a contiguous dynamic array.',
      explanation_hy: 'std::vector-ը տարրերը պահում է շարունակական դինամիկ զանգվածում։',
    },
    {
      id: 7,
      text: 'Which smart pointer has exclusive ownership of an object?',
      text_hy: 'Ո՞ր smart pointer-ն է ունի օբյեկտի բացառիկ տիրապետում։',
      options: ['std::shared_ptr', 'std::weak_ptr', 'std::unique_ptr', 'std::raw_ptr'],
      options_hy: ['std::shared_ptr', 'std::weak_ptr', 'std::unique_ptr', 'std::raw_ptr'],
      correctAnswer: 'std::unique_ptr',
      explanation: 'std::unique_ptr owns one object with exclusive ownership semantics.',
      explanation_hy: 'std::unique_ptr-ը տիրապետում է մեկ օբյեկտի բացառիկ տիրապետման սեմանտիկայով։',
    },
    {
      id: 8,
      text: 'Which access specifier allows members to be used only inside the class?',
      text_hy: 'Ո՞ր մուտքի սպեցիֆիկատորն է թույլ տալիս օգտագործել անդամները միայն class-ի ներսում։',
      options: ['public', 'protected', 'private', 'internal'],
      options_hy: ['public', 'protected', 'private', 'internal'],
      correctAnswer: 'private',
      explanation: 'private members are only accessible within the class itself.',
      explanation_hy: 'private անդամները հասանելի են միայն class-ի ներսում։',
    },
    {
      id: 9,
      text: 'Which feature allows one function name to have different parameter lists?',
      text_hy: 'Ո՞ր հատկությունն է թույլ տալիս մեկ ֆունկցիայի անունը ունենալ տարբեր պարամետրերի ցուցակներ։',
      options: ['Encapsulation', 'Overloading', 'Inheritance', 'Template specialization'],
      options_hy: ['Ինկապսուլյացիա', 'Գերբեռնում (Overloading)', 'Ժառանգում', 'Template-ի սպեցիալիզացիա'],
      correctAnswer: 'Overloading',
      explanation: 'Function overloading supports same name with different parameters.',
      explanation_hy: 'Ֆունկցիայի գերբեռնումը թույլ է տալիս նույն անունը տարբեր պարամետրերով։',
    },
    {
      id: 10,
      text: 'Which statement allocates memory dynamically in C++?',
      text_hy: 'Ո՞ր օպերատորն է C++-ում դինամիկ հիշողություն հատկացնում։',
      options: ['malloc', 'alloc', 'new', 'reserve'],
      options_hy: ['malloc', 'alloc', 'new', 'reserve'],
      correctAnswer: 'new',
      explanation: 'new allocates memory dynamically and returns a pointer.',
      explanation_hy: 'new-ը դինամիկ հատկացնում է հիշողություն և վերադարձնում ցուցիչ։',
    },
  ];
  const csharpQuizQuestions = [
    {
      id: 1,
      text: 'What platform does C# primarily run on?',
      text_hy: 'Ո՞ր հարթակի վրա է հիմնականում աշխատում C#-ը։',
      options: ['JVM', '.NET', 'Node.js runtime', 'Python VM'],
      options_hy: ['JVM', '.NET', 'Node.js runtime', 'Python VM'],
      correctAnswer: '.NET',
      explanation: 'C# applications primarily run on the .NET platform.',
      explanation_hy: 'C# հավելվածները հիմնականում աշխատում են .NET հարթակի վրա։',
    },
    {
      id: 2,
      text: 'Which keyword is used to define a class in C#?',
      text_hy: 'Ո՞ր բանալի բառով է C#-ում սահմանվում class-ը։',
      options: ['type', 'class', 'object', 'struct'],
      options_hy: ['type', 'class', 'object', 'struct'],
      correctAnswer: 'class',
      explanation: 'The class keyword is used to define classes.',
      explanation_hy: 'class բանալի բառը օգտագործվում է class-ներ սահմանելու համար։',
    },
    {
      id: 3,
      text: 'Which method is commonly used as the program entry point in console apps?',
      text_hy: 'Ո՞ր մեթոդն է սովորաբար օգտագործվում որպես ծրագրի մուտքի կետ կոնսոլ հավելվածներում։',
      options: ['Start()', 'Run()', 'Main()', 'Execute()'],
      options_hy: ['Start()', 'Run()', 'Main()', 'Execute()'],
      correctAnswer: 'Main()',
      explanation: 'Main() is the standard entry point in C# console applications.',
      explanation_hy: 'Main()-ը C# կոնսոլ հավելվածների ստանդարտ մուտքի կետն է։',
    },
    {
      id: 4,
      text: 'Which type in C# represents text?',
      text_hy: 'C#-ում ո՞ր տիպն է ներկայացնում տեքստ։',
      options: ['char[]', 'string', 'text', 'varchar'],
      options_hy: ['char[]', 'string', 'text', 'varchar'],
      correctAnswer: 'string',
      explanation: 'string is the built-in reference type for text data in C#.',
      explanation_hy: 'string-ը C#-ում տեքստային տվյալների համար ներկառուցված reference տիպ է։',
    },
    {
      id: 5,
      text: 'What does OOP stand for?',
      text_hy: 'Ինչպե՞ս է վերծանվում OOP-ն։',
      options: ['Object-Oriented Programming', 'Operator Optimization Process', 'Ordered Output Parsing', 'Open Object Platform'],
      options_hy: ['Object-Oriented Programming', 'Operator Optimization Process', 'Ordered Output Parsing', 'Open Object Platform'],
      correctAnswer: 'Object-Oriented Programming',
      explanation: 'OOP stands for Object-Oriented Programming.',
      explanation_hy: 'OOP-ն նշանակում է Object-Oriented Programming (օբյեկտ-կողմնորոշված ծրագրավորում)։',
    },
    {
      id: 6,
      text: 'Which access modifier allows members to be used only inside the same class?',
      text_hy: 'Ո՞ր մուտքի մոդիֆիկատորն է թույլ տալիս անդամները օգտագործել միայն նույն class-ի ներսում։',
      options: ['public', 'protected', 'private', 'internal'],
      options_hy: ['public', 'protected', 'private', 'internal'],
      correctAnswer: 'private',
      explanation: 'private members are accessible only within the declaring class.',
      explanation_hy: 'private անդամները հասանելի են միայն հայտարարող class-ի ներսում։',
    },
    {
      id: 7,
      text: 'Which symbol is commonly used for generic type parameters in C# examples?',
      text_hy: 'Ո՞ր նշանն է սովորաբար օգտագործվում C# օրինակներում generic տիպի պարամետրերի համար։',
      options: ['<T>', '[T]', '(T)', '{T}'],
      options_hy: ['<T>', '[T]', '(T)', '{T}'],
      correctAnswer: '<T>',
      explanation: 'Generic types are commonly declared with angle brackets such as List<T>.',
      explanation_hy: 'Generic տիպերը սովորաբար հայտարարվում են անկյունավոր փակագծերով, ինչպիսին է List<T>-ն։',
    },
    {
      id: 8,
      text: 'Which C# feature defines a contract that classes can implement?',
      text_hy: 'C#-ի ո՞ր հատկությունն է սահմանում պայմանագիր, որը class-ները կարող են իրականացնել։',
      options: ['namespace', 'interface', 'attribute', 'delegate'],
      options_hy: ['namespace', 'interface', 'attribute', 'delegate'],
      correctAnswer: 'interface',
      explanation: 'Interfaces define contracts that implementing classes must satisfy.',
      explanation_hy: 'Interface-ները սահմանում են պայմանագրեր, որոնք իրականացնող class-ները պետք է բավարարեն։',
    },
    {
      id: 9,
      text: 'Which collection type stores key-value pairs in C#?',
      text_hy: 'C#-ում ո՞ր հավաքածուի տիպն է պահում բանալի-արժեք զույգեր։',
      options: ['List<T>', 'Queue<T>', 'Dictionary<TKey, TValue>', 'Stack<T>'],
      options_hy: ['List<T>', 'Queue<T>', 'Dictionary<TKey, TValue>', 'Stack<T>'],
      correctAnswer: 'Dictionary<TKey, TValue>',
      explanation: 'Dictionary<TKey, TValue> stores values by key.',
      explanation_hy: 'Dictionary<TKey, TValue>-ը արժեքները պահում է բանալիով։',
    },
    {
      id: 10,
      text: 'What keyword is used to create an object instance?',
      text_hy: 'Ո՞ր բանալի բառն է օգտագործվում օբյեկտի օրինակ ստեղծելու համար։',
      options: ['create', 'instanceof', 'new', 'make'],
      options_hy: ['create', 'instanceof', 'new', 'make'],
      correctAnswer: 'new',
      explanation: 'new allocates and initializes a new object instance.',
      explanation_hy: 'new-ը հատկացնում և նախաստորագրում է նոր օբյեկտի օրինակ։',
    },
  ];
  const sqlQuizQuestions = [
    {
      id: 1,
      text: 'What does SQL stand for?',
      text_hy: 'Ինչպե՞ս է վերծանվում SQL-ը։',
      options: ['Structured Query Language', 'Simple Query Logic', 'System Query Layer', 'Sequential Question Language'],
      options_hy: ['Structured Query Language', 'Simple Query Logic', 'System Query Layer', 'Sequential Question Language'],
      correctAnswer: 'Structured Query Language',
      explanation: 'SQL stands for Structured Query Language.',
      explanation_hy: 'SQL-ը նշանակում է Structured Query Language (կառուցվածքային հարցումների լեզու)։',
    },
    {
      id: 2,
      text: 'Which SQL statement is used to retrieve data from a table?',
      text_hy: 'Ո՞ր SQL օպերատորն է օգտագործվում աղյուսակից տվյալներ ստանալու համար։',
      options: ['GET', 'FETCH', 'SELECT', 'SHOW'],
      options_hy: ['GET', 'FETCH', 'SELECT', 'SHOW'],
      correctAnswer: 'SELECT',
      explanation: 'SELECT is used to read rows from tables.',
      explanation_hy: 'SELECT-ը օգտագործվում է աղյուսակներից տողեր կարդալու համար։',
    },
    {
      id: 3,
      text: 'Which clause is used to filter rows?',
      text_hy: 'Ո՞ր հատվածն է օգտագործվում տողերը զտելու համար։',
      options: ['ORDER BY', 'WHERE', 'GROUP BY', 'LIMIT'],
      options_hy: ['ORDER BY', 'WHERE', 'GROUP BY', 'LIMIT'],
      correctAnswer: 'WHERE',
      explanation: 'WHERE applies conditions to filter returned rows.',
      explanation_hy: 'WHERE-ը կիրառում է պայմաններ՝ վերադարձվող տողերը զտելու համար։',
    },
    {
      id: 4,
      text: 'Which keyword sorts results in ascending or descending order?',
      text_hy: 'Ո՞ր բանալի բառն է արդյունքները դասավորում աճման կամ նվազման կարգով։',
      options: ['SORT', 'ORDER BY', 'ARRANGE', 'GROUP BY'],
      options_hy: ['SORT', 'ORDER BY', 'ARRANGE', 'GROUP BY'],
      correctAnswer: 'ORDER BY',
      explanation: 'ORDER BY controls sorting and supports ASC or DESC.',
      explanation_hy: 'ORDER BY-ը վերահսկում է տեսակավորումը և աջակցում ASC կամ DESC-ին։',
    },
    {
      id: 5,
      text: 'Which clause is commonly used to return only the first N rows?',
      text_hy: 'Ո՞ր հատվածն է սովորաբար օգտագործվում միայն առաջին N տողերը վերադարձնելու համար։',
      options: ['TOP', 'LIMIT', 'FIRST', 'RANGE'],
      options_hy: ['TOP', 'LIMIT', 'FIRST', 'RANGE'],
      correctAnswer: 'LIMIT',
      explanation: 'LIMIT restricts the number of rows returned.',
      explanation_hy: 'LIMIT-ը սահմանափակում է վերադարձվող տողերի քանակը։',
    },
    {
      id: 6,
      text: 'Which JOIN returns rows that have matching values in both tables?',
      text_hy: 'Ո՞ր JOIN-ն է վերադարձնում այն տողերը, որոնք ունեն համընկնող արժեքներ երկու աղյուսակներում։',
      options: ['LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN'],
      options_hy: ['LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN'],
      correctAnswer: 'INNER JOIN',
      explanation: 'INNER JOIN keeps only rows where join condition matches in both tables.',
      explanation_hy: 'INNER JOIN-ը պահում է միայն այն տողերը, որտեղ միացման պայմանը համընկնում է երկու աղյուսակներում։',
    },
    {
      id: 7,
      text: 'Which function returns the number of rows?',
      text_hy: 'Ո՞ր ֆունկցիան է վերադարձնում տողերի քանակը։',
      options: ['SUM()', 'TOTAL()', 'COUNT()', 'ROWS()'],
      options_hy: ['SUM()', 'TOTAL()', 'COUNT()', 'ROWS()'],
      correctAnswer: 'COUNT()',
      explanation: 'COUNT() is used to count rows or non-null values.',
      explanation_hy: 'COUNT()-ը օգտագործվում է տողերը կամ ոչ null արժեքները հաշվելու համար։',
    },
    {
      id: 8,
      text: 'Which clause is required when using aggregate results by category?',
      text_hy: 'Ո՞ր հատվածն է պահանջվում, երբ կատեգորիայով օգտագործվում են ագրեգատային արդյունքներ։',
      options: ['GROUP BY', 'ORDER BY', 'WHERE', 'LIMIT'],
      options_hy: ['GROUP BY', 'ORDER BY', 'WHERE', 'LIMIT'],
      correctAnswer: 'GROUP BY',
      explanation: 'GROUP BY groups rows so aggregate functions can be calculated per group.',
      explanation_hy: 'GROUP BY-ը խմբավորում է տողերը, որպեսզի ագրեգատային ֆունկցիաները հաշվվեն ըստ խմբերի։',
    },
    {
      id: 9,
      text: 'Which statement adds a new row into a table?',
      text_hy: 'Ո՞ր օպերատորն է աղյուսակ ավելացնում նոր տող։',
      options: ['CREATE', 'INSERT INTO', 'UPDATE', 'ALTER'],
      options_hy: ['CREATE', 'INSERT INTO', 'UPDATE', 'ALTER'],
      correctAnswer: 'INSERT INTO',
      explanation: 'INSERT INTO adds new records to a table.',
      explanation_hy: 'INSERT INTO-ն ավելացնում է նոր գրառումներ աղյուսակում։',
    },
    {
      id: 10,
      text: 'Which statement changes existing values in a table?',
      text_hy: 'Ո՞ր օպերատորն է փոխում գոյություն ունեցող արժեքները աղյուսակում։',
      options: ['CHANGE', 'MODIFY', 'UPDATE', 'REPLACE'],
      options_hy: ['CHANGE', 'MODIFY', 'UPDATE', 'REPLACE'],
      correctAnswer: 'UPDATE',
      explanation: 'UPDATE modifies existing rows, usually with a WHERE condition.',
      explanation_hy: 'UPDATE-ը փոփոխում է գոյություն ունեցող տողերը, սովորաբար WHERE պայմանով։',
    },
  ];
  const algorithmsQuizQuestions = [
    {
      id: 1,
      text: 'What is the main purpose of an algorithm?',
      text_hy: 'Ո՞րն է ալգորիթմի հիմնական նպատակը։',
      options: ['Design UI screens', 'Store files', 'Solve a problem step-by-step', 'Manage server ports'],
      options_hy: ['Դիզայն անել UI էկրաններ', 'Պահել ֆայլեր', 'Քայլ առ քայլ լուծել խնդիր', 'Կառավարել սերվերի պորտերը'],
      correctAnswer: 'Solve a problem step-by-step',
      explanation: 'An algorithm is a sequence of steps to solve a defined problem.',
      explanation_hy: 'Ալգորիթմը քայլերի հաջորդականություն է՝ սահմանված խնդիրը լուծելու համար։',
    },
    {
      id: 2,
      text: 'Which notation describes growth rate as input size increases?',
      text_hy: 'Ո՞ր նշումն է նկարագրում աճի արագությունը մուտքի չափի մեծացմանը զուգահեռ։',
      options: ['HTTP', 'Big-O', 'JSON', 'ASCII'],
      options_hy: ['HTTP', 'Big-O', 'JSON', 'ASCII'],
      correctAnswer: 'Big-O',
      explanation: 'Big-O notation expresses how runtime or memory grows with input size.',
      explanation_hy: 'Big-O նշումը արտահայտում է, թե ինչպես է աշխատաժամանակը կամ հիշողությունը աճում մուտքի չափի հետ։',
    },
    {
      id: 3,
      text: 'What is the time complexity of binary search on a sorted array?',
      text_hy: 'Ո՞րն է դասավորված զանգվածի վրա երկուական որոնման ժամանակային բարդությունը։',
      options: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
      options_hy: ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
      correctAnswer: 'O(log n)',
      explanation: 'Binary search halves the search space each step, giving logarithmic time.',
      explanation_hy: 'Երկուական որոնումը յուրաքանչյուր քայլին կիսում է որոնման տարածքը՝ ապահովելով լոգարիթմական ժամանակ։',
    },
    {
      id: 4,
      text: 'Which sorting algorithm has average time complexity O(n log n)?',
      text_hy: 'Տեսակավորման ո՞ր ալգորիթմն ունի միջին ժամանակային բարդություն O(n log n)։',
      options: ['Bubble sort', 'Selection sort', 'Merge sort', 'Insertion sort'],
      options_hy: ['Bubble sort', 'Selection sort', 'Merge sort', 'Insertion sort'],
      correctAnswer: 'Merge sort',
      explanation: 'Merge sort consistently runs in O(n log n) time on average and worst case.',
      explanation_hy: 'Merge sort-ը հետևողականորեն աշխատում է O(n log n) ժամանակում միջին և վատագույն դեպքում։',
    },
    {
      id: 5,
      text: 'Which algorithm checks items one by one from start to end?',
      text_hy: 'Ո՞ր ալգորիթմն է ստուգում տարրերը մեկ առ մեկ՝ սկզբից մինչև վերջ։',
      options: ['Binary search', 'Linear search', 'Depth-first search', 'Heap sort'],
      options_hy: ['Binary search', 'Linear search', 'Depth-first search', 'Heap sort'],
      correctAnswer: 'Linear search',
      explanation: 'Linear search scans each element sequentially until a match is found.',
      explanation_hy: 'Linear search-ը յուրաքանչյուր տարր սկանավորում է հաջորդաբար, մինչև համընկնում գտնի։',
    },
    {
      id: 6,
      text: 'What is the worst-case time complexity of bubble sort?',
      text_hy: 'Ո՞րն է bubble sort-ի վատագույն դեպքի ժամանակային բարդությունը։',
      options: ['O(log n)', 'O(n)', 'O(n^2)', 'O(n log n)'],
      options_hy: ['O(log n)', 'O(n)', 'O(n^2)', 'O(n log n)'],
      correctAnswer: 'O(n^2)',
      explanation: 'Bubble sort may compare nearly all pairs in nested passes, yielding quadratic time.',
      explanation_hy: 'Bubble sort-ը կարող է համեմատել գրեթե բոլոր զույգերը ներդրված անցումներով՝ տալով քառակուսի ժամանակ։',
    },
    {
      id: 7,
      text: 'Which data structure is typically used for breadth-first search (BFS)?',
      text_hy: 'Ո՞ր տվյալների կառուցվածքն է սովորաբար օգտագործվում breadth-first search-ի (BFS) համար։',
      options: ['Stack', 'Queue', 'Set', 'Hash map'],
      options_hy: ['Stack', 'Queue', 'Set', 'Hash map'],
      correctAnswer: 'Queue',
      explanation: 'BFS explores level-by-level and uses a queue to process nodes in FIFO order.',
      explanation_hy: 'BFS-ը ուսումնասիրում է մակարդակ առ մակարդակ և օգտագործում է queue՝ հանգույցները FIFO կարգով մշակելու համար։',
    },
    {
      id: 8,
      text: 'What does space complexity measure?',
      text_hy: 'Ի՞նչ է չափում space complexity-ն։',
      options: ['Execution time only', 'Number of CPU cores', 'Memory usage growth', 'Internet speed'],
      options_hy: ['Միայն կատարման ժամանակը', 'CPU միջուկների քանակը', 'Հիշողության օգտագործման աճը', 'Ինտերնետի արագությունը'],
      correctAnswer: 'Memory usage growth',
      explanation: 'Space complexity captures how additional memory requirements grow with input size.',
      explanation_hy: 'Space complexity-ը ցույց է տալիս, թե ինչպես են լրացուցիչ հիշողության պահանջները աճում մուտքի չափի հետ։',
    },
    {
      id: 9,
      text: 'Why are edge cases important when testing algorithms?',
      text_hy: 'Ինչու՞ են edge case-երը կարևոր ալգորիթմները փորձարկելիս։',
      options: ['They improve UI colors', 'They reveal boundary-condition bugs', 'They increase file size', 'They remove all loops'],
      options_hy: ['Դրանք բարելավում են UI գույները', 'Դրանք բացահայտում են սահմանային պայմանների սխալներ', 'Դրանք մեծացնում են ֆայլի չափը', 'Դրանք հեռացնում են բոլոր ցիկլերը'],
      correctAnswer: 'They reveal boundary-condition bugs',
      explanation: 'Edge cases like empty inputs or single-element arrays often expose hidden logic errors.',
      explanation_hy: 'Edge case-երը, ինչպիսիք են դատարկ մուտքերը կամ մեկ տարրով զանգվածները, հաճախ բացահայտում են թաքնված տրամաբանական սխալներ։',
    },
    {
      id: 10,
      text: 'Which complexity is generally better for large n?',
      text_hy: 'Մեծ n-ի դեպքում ո՞ր բարդությունն է ընդհանրապես ավելի լավը։',
      options: ['O(n^2)', 'O(n log n)', 'O(2^n)', 'O(n!)'],
      options_hy: ['O(n^2)', 'O(n log n)', 'O(2^n)', 'O(n!)'],
      correctAnswer: 'O(n log n)',
      explanation: 'For large inputs, O(n log n) scales much better than quadratic or exponential complexities.',
      explanation_hy: 'Մեծ մուտքերի համար O(n log n)-ը շատ ավելի լավ է մասշտաբավորվում, քան քառակուսի կամ էքսպոնենցիալ բարդությունները։',
    },
  ];

  const typescriptQuizQuestions = [
    {
      id: 1,
      text: 'What does TypeScript add to JavaScript?',
      text_hy: 'Ի՞նչ է TypeScript-ը ավելացնում JavaScript-ին։',
      options: ['Static typing', 'Automatic deployment', 'Built-in database', 'Native mobile APIs'],
      options_hy: ['Ստատիկ տիպավորում', 'Ավտոմատ տեղադրում', 'Ներկառուցված տվյալների բազա', 'Բնիկ մոբայլ API-ներ'],
      correctAnswer: 'Static typing',
      explanation: 'TypeScript is a typed superset of JavaScript that adds static types.',
      explanation_hy: 'TypeScript-ը JavaScript-ի տիպավորված սուպերսեթ է, որը ավելացնում է ստատիկ տիպեր։',
    },
    {
      id: 2,
      text: 'Which file extension is used for TypeScript source files?',
      text_hy: 'Ո՞ր ֆայլի ընդլայնումն է օգտագործվում TypeScript աղբյուրների համար։',
      options: ['.ts', '.typescript', '.tjs', '.tsx-only'],
      options_hy: ['.ts', '.typescript', '.tjs', '.tsx-only'],
      correctAnswer: '.ts',
      explanation: 'TypeScript source files use the .ts extension (and .tsx for React).',
      explanation_hy: 'TypeScript աղբյուր ֆայլերը օգտագործում են .ts ընդլայնումը (և .tsx՝ React-ի համար)։',
    },
    {
      id: 3,
      text: 'Which syntax declares a variable with a string type?',
      text_hy: 'Ո՞ր սինտաքսն է հայտարարում string տիպի փոփոխական։',
      options: ['let name: string', 'let name = string', 'string name;', 'let name as String'],
      options_hy: ['let name: string', 'let name = string', 'string name;', 'let name as String'],
      correctAnswer: 'let name: string',
      explanation: 'TypeScript type annotations use the form `identifier: Type`.',
      explanation_hy: 'TypeScript-ի տիպի նշումները օգտագործում են `identifier: Type` ձևը։',
    },
    {
      id: 4,
      text: 'What is an interface used for in TypeScript?',
      text_hy: 'Ինչի՞ համար է TypeScript-ում օգտագործվում interface-ը։',
      options: ['Describing the shape of an object', 'Running build scripts', 'Loading CSS files', 'Compiling binary code'],
      options_hy: ['Օբյեկտի կառուցվածքը նկարագրելու համար', 'Build սկրիպտներ գործարկելու համար', 'CSS ֆայլեր բեռնելու համար', 'Երկուական կոդ կոմպիլելու համար'],
      correctAnswer: 'Describing the shape of an object',
      explanation: 'Interfaces define the expected shape of objects.',
      explanation_hy: 'Interface-ները սահմանում են օբյեկտների սպասվող կառուցվածքը։',
    },
    {
      id: 5,
      text: 'Which type represents a value that can be either a string or a number?',
      text_hy: 'Ո՞ր տիպն է ներկայացնում արժեք, որը կարող է լինել կամ string, կամ number։',
      options: ['string & number', 'string | number', 'any', 'unknown'],
      options_hy: ['string & number', 'string | number', 'any', 'unknown'],
      correctAnswer: 'string | number',
      explanation: 'The union operator `|` allows multiple possible types.',
      explanation_hy: '`|` միավորման օպերատորը թույլ է տալիս մի քանի հնարավոր տիպեր։',
    },
    {
      id: 6,
      text: 'Which tool typically compiles TypeScript to JavaScript?',
      text_hy: 'Ո՞ր գործիքն է սովորաբար կոմպիլում TypeScript-ը JavaScript-ի։',
      options: ['tsc', 'npm', 'babel-cli only', 'node'],
      options_hy: ['tsc', 'npm', 'միայն babel-cli', 'node'],
      correctAnswer: 'tsc',
      explanation: 'The TypeScript compiler `tsc` emits JavaScript from TypeScript.',
      explanation_hy: 'TypeScript-ի կոմպիլյատորը `tsc` TypeScript-ից արտադրում է JavaScript։',
    },
    {
      id: 7,
      text: 'Which config file controls TypeScript compilation options?',
      text_hy: 'Ո՞ր կոնֆիգուրացիոն ֆայլն է վերահսկում TypeScript-ի կոմպիլյացիայի ընտրանքները։',
      options: ['tsconfig.json', 'typescript.yml', '.tsrc', 'ts.config.js'],
      options_hy: ['tsconfig.json', 'typescript.yml', '.tsrc', 'ts.config.js'],
      correctAnswer: 'tsconfig.json',
      explanation: 'tsconfig.json stores compiler options for a TS project.',
      explanation_hy: 'tsconfig.json-ը պահում է TS նախագծի կոմպիլյատորի ընտրանքները։',
    },
    {
      id: 8,
      text: 'What does the `readonly` modifier do on an object property?',
      text_hy: 'Ի՞նչ է անում `readonly` մոդիֆիկատորը օբյեկտի հատկության վրա։',
      options: ['Prevents reassignment after initialization', 'Makes it private', 'Hides it from JSON', 'Removes it at runtime'],
      options_hy: ['Կանխում է վերասահմանումը նախաստորագրումից հետո', 'Դարձնում է այն private', 'Թաքցնում է JSON-ից', 'Հեռացնում է runtime-ին'],
      correctAnswer: 'Prevents reassignment after initialization',
      explanation: '`readonly` blocks further assignment after a property is set.',
      explanation_hy: '`readonly`-ն արգելում է հետագա վերասահմանումը, երբ հատկությունը սահմանված է։',
    },
    {
      id: 9,
      text: 'Which type should be preferred over `any` for truly unknown values?',
      text_hy: 'Ո՞ր տիպն է լավ որ առավելություն տալիս `any`-ին իսկապես անհայտ արժեքների համար։',
      options: ['never', 'void', 'unknown', 'object'],
      options_hy: ['never', 'void', 'unknown', 'object'],
      correctAnswer: 'unknown',
      explanation: '`unknown` is type-safer than `any` because it forces checks.',
      explanation_hy: '`unknown`-ը ավելի տիպ-անվտանգ է, քան `any`-ը, քանի որ այն ստիպում է ստուգումներ կատարել։',
    },
    {
      id: 10,
      text: 'Which feature lets you create reusable components for many types?',
      text_hy: 'Ո՞ր հատկությունն է թույլ տալիս ստեղծել վերաօգտագործելի կառուցվածքներ բազմաթիվ տիպերի համար։',
      options: ['Generics', 'Decorators', 'Enums', 'Namespaces'],
      options_hy: ['Generic-ներ', 'Decorator-ներ', 'Enum-ներ', 'Namespace-ներ'],
      correctAnswer: 'Generics',
      explanation: 'Generics parameterize types so code works with many types safely.',
      explanation_hy: 'Generic-ները պարամետրավորում են տիպերը, որպեսզի կոդը անվտանգ աշխատի բազմաթիվ տիպերի հետ։',
    },
  ];
  const gitQuizQuestions = [
    {
      id: 1,
      text: 'What is Git primarily used for?',
      text_hy: 'Հիմնականում ինչի՞ համար է օգտագործվում Git-ը։',
      options: ['Version control', 'Image editing', 'Database migrations', 'Video rendering'],
      options_hy: ['Տարբերակների վերահսկում', 'Պատկերի խմբագրում', 'Տվյալների բազայի միգրացիաներ', 'Վիդեոյի արտաբերում'],
      correctAnswer: 'Version control',
      explanation: 'Git is a distributed version control system for tracking code changes.',
      explanation_hy: 'Git-ը բաշխված տարբերակների վերահսկման համակարգ է՝ կոդի փոփոխությունները հետևելու համար։',
    },
    {
      id: 2,
      text: 'Which command creates a new Git repository in the current folder?',
      text_hy: 'Ո՞ր հրամանն է ստեղծում նոր Git repository ընթացիկ թղթապանակում։',
      options: ['git init', 'git start', 'git new', 'git create'],
      options_hy: ['git init', 'git start', 'git new', 'git create'],
      correctAnswer: 'git init',
      explanation: '`git init` initializes a new repository in the current directory.',
      explanation_hy: '`git init`-ը նախաստորագրում է նոր repository ընթացիկ գրացուցակում։',
    },
    {
      id: 3,
      text: 'Which command stages changes for the next commit?',
      text_hy: 'Ո՞ր հրամանն է պատրաստում փոփոխությունները հաջորդ commit-ի համար։',
      options: ['git add', 'git commit', 'git push', 'git stage'],
      options_hy: ['git add', 'git commit', 'git push', 'git stage'],
      correctAnswer: 'git add',
      explanation: '`git add` moves changes from the working tree to the staging area.',
      explanation_hy: '`git add`-ը փոփոխությունները աշխատանքային ծառից տեղափոխում է staging-ի տարածք։',
    },
    {
      id: 4,
      text: 'Which command records staged changes into history?',
      text_hy: 'Ո՞ր հրամանն է staging-ի փոփոխությունները գրանցում պատմության մեջ։',
      options: ['git save', 'git commit', 'git record', 'git store'],
      options_hy: ['git save', 'git commit', 'git record', 'git store'],
      correctAnswer: 'git commit',
      explanation: '`git commit` creates a new commit from staged changes.',
      explanation_hy: '`git commit`-ը ստեղծում է նոր commit staging-ի փոփոխություններից։',
    },
    {
      id: 5,
      text: 'Which command downloads a repository from a remote URL?',
      text_hy: 'Ո՞ր հրամանն է ներբեռնում repository-ն հեռավոր URL-ից։',
      options: ['git clone', 'git pull', 'git download', 'git fetch'],
      options_hy: ['git clone', 'git pull', 'git download', 'git fetch'],
      correctAnswer: 'git clone',
      explanation: '`git clone <url>` downloads a copy of an existing remote repository.',
      explanation_hy: '`git clone <url>`-ը ներբեռնում է գոյություն ունեցող հեռավոր repository-ի պատճեն։',
    },
    {
      id: 6,
      text: 'Which command sends local commits to a remote repository?',
      text_hy: 'Ո՞ր հրամանն է լոկալ commit-երը ուղարկում հեռավոր repository։',
      options: ['git push', 'git send', 'git upload', 'git remote'],
      options_hy: ['git push', 'git send', 'git upload', 'git remote'],
      correctAnswer: 'git push',
      explanation: '`git push` uploads local commits to the remote branch.',
      explanation_hy: '`git push`-ը վերբեռնում է լոկալ commit-երը հեռավոր ճյուղին։',
    },
    {
      id: 7,
      text: 'Which command fetches and integrates remote changes?',
      text_hy: 'Ո՞ր հրամանն է բերում և միավորում հեռավոր փոփոխությունները։',
      options: ['git pull', 'git fetch-only', 'git merge remote', 'git sync'],
      options_hy: ['git pull', 'git fetch-only', 'git merge remote', 'git sync'],
      correctAnswer: 'git pull',
      explanation: '`git pull` runs fetch and merge together to bring remote changes.',
      explanation_hy: '`git pull`-ը միասին գործարկում է fetch և merge՝ հեռավոր փոփոխությունները բերելու համար։',
    },
    {
      id: 8,
      text: 'Which command creates a new branch?',
      text_hy: 'Ո՞ր հրամանն է ստեղծում նոր ճյուղ։',
      options: ['git branch <name>', 'git new-branch', 'git create-branch', 'git fork'],
      options_hy: ['git branch <name>', 'git new-branch', 'git create-branch', 'git fork'],
      correctAnswer: 'git branch <name>',
      explanation: '`git branch <name>` creates a new branch at the current commit.',
      explanation_hy: '`git branch <name>`-ը ստեղծում է նոր ճյուղ ընթացիկ commit-ի վրա։',
    },
    {
      id: 9,
      text: 'Which command shows the current state of the working tree?',
      text_hy: 'Ո՞ր հրամանն է ցույց տալիս աշխատանքային ծառի ընթացիկ վիճակը։',
      options: ['git state', 'git status', 'git info', 'git check'],
      options_hy: ['git state', 'git status', 'git info', 'git check'],
      correctAnswer: 'git status',
      explanation: '`git status` lists staged, unstaged, and untracked changes.',
      explanation_hy: '`git status`-ը ցույց է տալիս staged, unstaged և չհետևված փոփոխությունները։',
    },
    {
      id: 10,
      text: 'What does a Git commit hash uniquely identify?',
      text_hy: 'Ի՞նչն է եզակիորեն նույնականացնում Git commit hash-ը։',
      options: ['A specific snapshot in history', 'Your username', 'The branch name only', 'The remote URL'],
      options_hy: ['Պատմության կոնկրետ snapshot', 'Ձեր օգտատիրոջ անունը', 'Միայն ճյուղի անունը', 'Հեռավոր URL-ը'],
      correctAnswer: 'A specific snapshot in history',
      explanation: 'Each commit hash uniquely identifies a snapshot of the repository.',
      explanation_hy: 'Յուրաքանչյուր commit hash եզակիորեն նույնականացնում է repository-ի snapshot-ը։',
    },
  ];
  const nodejsQuizQuestions = [
    {
      id: 1,
      text: 'What is Node.js?',
      text_hy: 'Ի՞նչ է Node.js-ը։',
      options: ['A JavaScript runtime built on V8', 'A browser', 'A database engine', 'A CSS preprocessor'],
      options_hy: ['V8-ի վրա կառուցված JavaScript runtime', 'Բրաուզեր', 'Տվյալների բազայի շարժիչ', 'CSS նախապրոցեսոր'],
      correctAnswer: 'A JavaScript runtime built on V8',
      explanation: 'Node.js is a server-side JavaScript runtime based on the V8 engine.',
      explanation_hy: 'Node.js-ը V8 շարժիչի վրա հիմնված սերվերային JavaScript runtime է։',
    },
    {
      id: 2,
      text: 'Which file describes project dependencies and scripts?',
      text_hy: 'Ո՞ր ֆայլն է նկարագրում նախագծի կախվածությունները և սկրիպտները։',
      options: ['package.json', 'node.config', 'deps.json', 'project.toml'],
      options_hy: ['package.json', 'node.config', 'deps.json', 'project.toml'],
      correctAnswer: 'package.json',
      explanation: 'package.json stores metadata, dependencies, and npm scripts.',
      explanation_hy: 'package.json-ը պահում է մետատվյալներ, կախվածություններ և npm սկրիպտներ։',
    },
    {
      id: 3,
      text: 'Which command installs dependencies listed in package.json?',
      text_hy: 'Ո՞ր հրամանն է տեղադրում package.json-ում նշված կախվածությունները։',
      options: ['npm install', 'node install', 'npm add-all', 'deps install'],
      options_hy: ['npm install', 'node install', 'npm add-all', 'deps install'],
      correctAnswer: 'npm install',
      explanation: '`npm install` reads package.json and installs all listed packages.',
      explanation_hy: '`npm install`-ը կարդում է package.json-ը և տեղադրում է բոլոր նշված փաթեթները։',
    },
    {
      id: 4,
      text: 'Which module system does modern Node support?',
      text_hy: 'Ո՞ր մոդուլների համակարգն է աջակցում ժամանակակից Node-ը։',
      options: ['CommonJS and ES Modules', 'Only AMD', 'Only UMD', 'Only RequireJS'],
      options_hy: ['CommonJS և ES Module-ներ', 'Միայն AMD', 'Միայն UMD', 'Միայն RequireJS'],
      correctAnswer: 'CommonJS and ES Modules',
      explanation: 'Modern Node supports both CommonJS (require) and ES Modules (import).',
      explanation_hy: 'Ժամանակակից Node-ը աջակցում է և CommonJS (require) և ES Module-ներ (import)։',
    },
    {
      id: 5,
      text: 'Which built-in object provides information about the current process?',
      text_hy: 'Ո՞ր ներկառուցված օբյեկտն է տալիս տեղեկություն ընթացիկ պրոցեսի մասին։',
      options: ['process', 'env', 'runtime', 'globalNode'],
      options_hy: ['process', 'env', 'runtime', 'globalNode'],
      correctAnswer: 'process',
      explanation: 'The `process` global exposes info about the running Node process.',
      explanation_hy: '`process` գլոբալը տրամադրում է աշխատող Node պրոցեսի մասին տեղեկություն։',
    },
    {
      id: 6,
      text: 'Which core module handles file system operations?',
      text_hy: 'Ո՞ր հիմնական մոդուլն է մշակում ֆայլային համակարգի գործողությունները։',
      options: ['fs', 'path', 'os', 'net'],
      options_hy: ['fs', 'path', 'os', 'net'],
      correctAnswer: 'fs',
      explanation: 'The `fs` module exposes APIs for file I/O.',
      explanation_hy: '`fs` մոդուլը տրամադրում է ֆայլային I/O-ի API-ներ։',
    },
    {
      id: 7,
      text: 'What does the event loop enable in Node.js?',
      text_hy: 'Ի՞նչ է թույլ տալիս իրականացնել event loop-ը Node.js-ում։',
      options: ['Non-blocking asynchronous I/O', 'Direct GPU access', 'Synchronous DNS only', 'Custom bytecode'],
      options_hy: ['Ոչ արգելափակող ասինխրոն I/O', 'Ուղղակի GPU հասանելիություն', 'Միայն սինխրոն DNS', 'Սեփական bytecode'],
      correctAnswer: 'Non-blocking asynchronous I/O',
      explanation: 'The event loop lets Node handle many I/O tasks concurrently without blocking.',
      explanation_hy: 'Event loop-ը թույլ է տալիս Node-ին զուգահեռ մշակել բազմաթիվ I/O առաջադրանքներ՝ առանց արգելափակման։',
    },
    {
      id: 8,
      text: 'Which popular framework is used to build web APIs in Node?',
      text_hy: 'Ո՞ր հանրաճանաչ framework-ն է օգտագործվում Node-ում վեբ API-ներ կառուցելու համար։',
      options: ['Express', 'Angular', 'Rails', 'Django'],
      options_hy: ['Express', 'Angular', 'Rails', 'Django'],
      correctAnswer: 'Express',
      explanation: 'Express is a minimal, widely used web framework for Node.js.',
      explanation_hy: 'Express-ը Node.js-ի համար մինիմալ, լայնորեն օգտագործվող վեբ framework է։',
    },
    {
      id: 9,
      text: 'Which keyword pair is commonly used to write async code in modern Node?',
      text_hy: 'Ասինխրոն կոդ գրելու համար ո՞ր բանալի բառերի զույգն է սովորաբար օգտագործվում ժամանակակից Node-ում։',
      options: ['async / await', 'yield / defer', 'fork / spawn', 'then / catch only'],
      options_hy: ['async / await', 'yield / defer', 'fork / spawn', 'միայն then / catch'],
      correctAnswer: 'async / await',
      explanation: 'async/await provides ergonomic syntax for working with Promises.',
      explanation_hy: 'async/await-ը տալիս է հարմար սինտաքս Promise-ների հետ աշխատելու համար։',
    },
    {
      id: 10,
      text: 'Which file is typically the entry point of a Node app?',
      text_hy: 'Ո՞ր ֆայլն է սովորաբար Node հավելվածի մուտքի կետը։',
      options: ['index.js', 'start.js', 'main.node', 'entry.mjs-only'],
      options_hy: ['index.js', 'start.js', 'main.node', 'միայն entry.mjs'],
      correctAnswer: 'index.js',
      explanation: 'By convention, `index.js` is often the main entry file, though package.json "main" can override it.',
      explanation_hy: 'Պայմանագրով, `index.js`-ը հաճախ հիմնական մուտքի ֆայլն է, չնայած package.json-ի «main»-ը կարող է փոխարինել այն։',
    },
  ];
  const dockerQuizQuestions = [
    {
      id: 1,
      text: 'What is Docker mainly used for?',
      text_hy: 'Հիմնականում ինչի՞ համար է օգտագործվում Docker-ը։',
      options: ['Containerizing applications', 'Editing images', 'Managing DNS records', 'Compiling C++'],
      options_hy: ['Հավելվածների կոնտեյներացում', 'Պատկերների խմբագրում', 'DNS գրառումների կառավարում', 'C++-ի կոմպիլում'],
      correctAnswer: 'Containerizing applications',
      explanation: 'Docker packages apps and their dependencies into portable containers.',
      explanation_hy: 'Docker-ը հավելվածները և դրանց կախվածությունները փաթեթավորում է տեղափոխելի կոնտեյներների մեջ։',
    },
    {
      id: 2,
      text: 'Which file typically defines how to build a Docker image?',
      text_hy: 'Ո՞ր ֆայլն է սովորաբար սահմանում, թե ինչպես կառուցել Docker image։',
      options: ['Dockerfile', 'docker.yaml', 'image.json', 'container.conf'],
      options_hy: ['Dockerfile', 'docker.yaml', 'image.json', 'container.conf'],
      correctAnswer: 'Dockerfile',
      explanation: 'A Dockerfile is a text recipe describing how to build an image.',
      explanation_hy: 'Dockerfile-ը տեքստային բաղադրատոմս է, որը նկարագրում է, թե ինչպես կառուցել image։',
    },
    {
      id: 3,
      text: 'Which command builds a Docker image from a Dockerfile?',
      text_hy: 'Ո՞ր հրամանն է կառուցում Docker image Dockerfile-ից։',
      options: ['docker build', 'docker make', 'docker compile', 'docker create-image'],
      options_hy: ['docker build', 'docker make', 'docker compile', 'docker create-image'],
      correctAnswer: 'docker build',
      explanation: '`docker build` reads a Dockerfile and produces an image.',
      explanation_hy: '`docker build`-ը կարդում է Dockerfile-ը և արտադրում image։',
    },
    {
      id: 4,
      text: 'Which command runs a container from an image?',
      text_hy: 'Ո՞ր հրամանն է image-ից գործարկում կոնտեյներ։',
      options: ['docker run', 'docker start-image', 'docker execute', 'docker launch'],
      options_hy: ['docker run', 'docker start-image', 'docker execute', 'docker launch'],
      correctAnswer: 'docker run',
      explanation: '`docker run <image>` creates and starts a container from the image.',
      explanation_hy: '`docker run <image>`-ը image-ից ստեղծում և գործարկում է կոնտեյներ։',
    },
    {
      id: 5,
      text: 'Which command lists running containers?',
      text_hy: 'Ո՞ր հրամանն է ցուցակում աշխատող կոնտեյներները։',
      options: ['docker ps', 'docker list', 'docker show', 'docker containers'],
      options_hy: ['docker ps', 'docker list', 'docker show', 'docker containers'],
      correctAnswer: 'docker ps',
      explanation: '`docker ps` shows currently running containers.',
      explanation_hy: '`docker ps`-ը ցույց է տալիս ներկայումս աշխատող կոնտեյներները։',
    },
    {
      id: 6,
      text: 'What is a Docker image?',
      text_hy: 'Ի՞նչ է Docker image-ը։',
      options: ['A read-only template used to create containers', 'A running process', 'A type of database index', 'A CSS bundle'],
      options_hy: ['Միայն կարդալու տեմպլեյթ՝ կոնտեյներներ ստեղծելու համար', 'Աշխատող պրոցես', 'Տվյալների բազայի ինդեքսի տեսակ', 'CSS bundle'],
      correctAnswer: 'A read-only template used to create containers',
      explanation: 'Images are immutable snapshots used as the basis for containers.',
      explanation_hy: 'Image-ները անփոփոխ snapshot-ներ են, որոնք օգտագործվում են որպես կոնտեյներների հիմք։',
    },
    {
      id: 7,
      text: 'Which tool orchestrates multi-container apps with a YAML file?',
      text_hy: 'Ո՞ր գործիքն է YAML ֆայլով նվագավարում բազմակոնտեյներ հավելվածները։',
      options: ['docker compose', 'docker make', 'docker stack-only', 'docker merge'],
      options_hy: ['docker compose', 'docker make', 'միայն docker stack', 'docker merge'],
      correctAnswer: 'docker compose',
      explanation: 'Docker Compose uses a YAML file to define and run multi-container apps.',
      explanation_hy: 'Docker Compose-ը YAML ֆայլ է օգտագործում բազմակոնտեյներ հավելվածներ սահմանելու և գործարկելու համար։',
    },
    {
      id: 8,
      text: 'What does a container share with the host OS?',
      text_hy: 'Ի՞նչ է կոնտեյները կիսում host OS-ի հետ։',
      options: ['The kernel', 'A graphics card driver only', 'The login password', 'All disk partitions'],
      options_hy: ['Միջուկը (kernel)', 'Միայն գրաֆիկական քարտի դրայվերը', 'Մուտքի գաղտնաբառը', 'Բոլոր սկավառակային բաժինները'],
      correctAnswer: 'The kernel',
      explanation: 'Containers share the host OS kernel, unlike full virtual machines.',
      explanation_hy: 'Կոնտեյներները կիսում են host OS-ի միջուկը, ի տարբերություն լիարժեք վիրտուալ մեքենաների։',
    },
    {
      id: 9,
      text: 'Which Dockerfile instruction sets the default command?',
      text_hy: 'Dockerfile-ի ո՞ր հրահանգն է սահմանում լռելյայն հրամանը։',
      options: ['CMD', 'RUN', 'ENV', 'EXPOSE'],
      options_hy: ['CMD', 'RUN', 'ENV', 'EXPOSE'],
      correctAnswer: 'CMD',
      explanation: '`CMD` specifies the default command for containers started from the image.',
      explanation_hy: '`CMD`-ն սահմանում է լռելյայն հրամանը image-ից գործարկված կոնտեյներների համար։',
    },
    {
      id: 10,
      text: 'Which Dockerfile instruction declares a network port?',
      text_hy: 'Dockerfile-ի ո՞ր հրահանգն է հայտարարում ցանցային պորտ։',
      options: ['EXPOSE', 'PORT', 'NET', 'OPEN'],
      options_hy: ['EXPOSE', 'PORT', 'NET', 'OPEN'],
      correctAnswer: 'EXPOSE',
      explanation: 'EXPOSE documents the port the container listens on at runtime.',
      explanation_hy: 'EXPOSE-ն փաստաթղթավորում է այն պորտը, որի վրա կոնտեյները ունկնդրում է runtime-ի ժամանակ։',
    },
  ];

  await pool.query('DELETE FROM user_likes');
  await pool.query('DELETE FROM user_attempts');
  await pool.query('DELETE FROM article_view_logs');
  await pool.query('DELETE FROM articles');
  await pool.query('DELETE FROM quiz_results');
  await pool.query('DELETE FROM quizzes');

  for (const a of articles) {
    const wordCount = a.content.split(/\s+/).length;
    const timeToRead = Math.ceil(wordCount / 200);

    await pool.query(
      'INSERT INTO articles (title, description, content, category, time_to_read, title_en, title_hy, description_en, description_hy, content_en, content_hy, category_en, category_hy, video_id, is_featured, featured_order) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)',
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
        a.isFeatured || false,
        a.featuredOrder || null,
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
      'JavaScript-ի հիմունքների թեստ',
      'Small quiz database to practice core JavaScript concepts.',
      'Փոքր թեստերի հավաքածու՝ JavaScript-ի հիմնական գաղափարները կիրառելու համար։',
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
      'React-ի հիմունքների թեստ',
      'Small quiz database to practice core React concepts.',
      'Փոքր թեստերի հավաքածու՝ React-ի հիմնական գաղափարները կիրառելու համար։',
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
      'Vite-ի հիմունքների թեստ',
      'Small quiz database to practice core Vite concepts.',
      'Փոքր թեստերի հավաքածու՝ Vite-ի հիմնական գաղափարները կիրառելու համար։',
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
      'Python-ի հիմունքների թեստ',
      'Small quiz database to practice core Python concepts.',
      'Փոքր թեստերի հավաքածու՝ Python-ի հիմնական գաղափարները կիրառելու համար։',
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
      'C++-ի հիմունքների թեստ',
      'Small quiz database to practice core C++ concepts.',
      'Փոքր թեստերի հավաքածու՝ C++-ի հիմնական գաղափարները կիրառելու համար։',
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
      'C#-ի հիմունքների թեստ',
      'Small quiz database to practice core C# concepts.',
      'Փոքր թեստերի հավաքածու՝ C#-ի հիմնական գաղափարները կիրառելու համար։',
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
      'SQL-ի հիմունքների թեստ',
      'Small quiz database to practice core SQL concepts.',
      'Փոքր թեստերի հավաքածու՝ SQL-ի հիմնական գաղափարները կիրառելու համար։',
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
      'Ալգորիթմների հիմունքների թեստ',
      'Small quiz database to practice core algorithm concepts.',
      'Փոքր թեստերի հավաքածու՝ ալգորիթմների հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(algorithmsQuizQuestions),
      JSON.stringify(algorithmsQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'TypeScript Fundamentals Quiz',
      'Small quiz database to practice core TypeScript concepts.',
      'typescript',
      JSON.stringify(typescriptQuizQuestions),
      'TypeScript Fundamentals Quiz',
      'TypeScript-ի հիմունքների թեստ',
      'Small quiz database to practice core TypeScript concepts.',
      'Փոքր թեստերի հավաքածու՝ TypeScript-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(typescriptQuizQuestions),
      JSON.stringify(typescriptQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Git Fundamentals Quiz',
      'Small quiz database to practice core Git concepts.',
      'git',
      JSON.stringify(gitQuizQuestions),
      'Git Fundamentals Quiz',
      'Git-ի հիմունքների թեստ',
      'Small quiz database to practice core Git concepts.',
      'Փոքր թեստերի հավաքածու՝ Git-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(gitQuizQuestions),
      JSON.stringify(gitQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Node.js Fundamentals Quiz',
      'Small quiz database to practice core Node.js concepts.',
      'nodejs',
      JSON.stringify(nodejsQuizQuestions),
      'Node.js Fundamentals Quiz',
      'Node.js-ի հիմունքների թեստ',
      'Small quiz database to practice core Node.js concepts.',
      'Փոքր թեստերի հավաքածու՝ Node.js-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(nodejsQuizQuestions),
      JSON.stringify(nodejsQuizQuestions),
    ]
  );
  await pool.query(
    'INSERT INTO quizzes (title, description, language, questions, title_en, title_hy, description_en, description_hy, questions_en, questions_hy) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb, $10::jsonb)',
    [
      'Docker Fundamentals Quiz',
      'Small quiz database to practice core Docker concepts.',
      'docker',
      JSON.stringify(dockerQuizQuestions),
      'Docker Fundamentals Quiz',
      'Docker-ի հիմունքների թեստ',
      'Small quiz database to practice core Docker concepts.',
      'Փոքր թեստերի հավաքածու՝ Docker-ի հիմնական գաղափարները կիրառելու համար։',
      JSON.stringify(dockerQuizQuestions),
      JSON.stringify(dockerQuizQuestions),
    ]
  );

  await pool.query('DELETE FROM challenges');
  const challenges = [
    {
      title: 'Is Even',
      titleHy: 'Զույգ թվի ստուգում',
      description: 'Write a function `isEven(n)` that returns `true` if `n` is even, otherwise `false`.\n\n**Example:** `isEven(4) → true`, `isEven(7) → false`',
      descriptionHy: 'Գրեք `isEven(n)` ֆունկցիա, որը վերադարձնում է `true`, եթե `n`-ը զույգ է, հակառակ դեպքում՝ `false`։\n\n**Օրինակ․** `isEven(4) → true`, `isEven(7) → false`',
      starterCode: 'function isEven(n) {\n  // your code here\n}',
      testCode: 'if (isEven(4) === true && isEven(7) === false && isEven(0) === true) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 50,
      difficulty: 'easy',
    },
    {
      title: 'Reverse String',
      titleHy: 'Տողի հակադարձում',
      description: 'Write a function `reverseString(str)` that returns the reversed string.\n\n**Example:** `reverseString("hello") → "olleh"`',
      descriptionHy: 'Գրեք `reverseString(str)` ֆունկցիա, որը վերադարձնում է տողի հակադարձ տարբերակը։\n\n**Օրինակ․** `reverseString("hello") → "olleh"`',
      starterCode: 'function reverseString(str) {\n  // your code here\n}',
      testCode: 'if (reverseString("hello") === "olleh" && reverseString("a") === "a") { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 60,
      difficulty: 'easy',
    },
    {
      title: 'Factorial',
      titleHy: 'Ֆակտորիալ',
      description: 'Write a function `factorial(n)` that returns the factorial of `n` (`n >= 0`).\n\n**Example:** `factorial(5) → 120`',
      descriptionHy: 'Գրեք `factorial(n)` ֆունկցիա, որը վերադարձնում է `n`-ի ֆակտորիալը (`n >= 0`)։\n\n**Օրինակ․** `factorial(5) → 120`',
      starterCode: 'function factorial(n) {\n  // your code here\n}',
      testCode: 'if (factorial(0) === 1 && factorial(5) === 120 && factorial(3) === 6) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 80,
      difficulty: 'easy',
    },
    {
      title: 'Find Max In Array',
      titleHy: 'Գտնել առավելագույնը զանգվածում',
      description: 'Write a function `findMax(arr)` that returns the largest number in an array.\n\n**Example:** `findMax([1, 3, 2]) → 3`',
      descriptionHy: 'Գրեք `findMax(arr)` ֆունկցիա, որը վերադարձնում է զանգվածի ամենամեծ թիվը։\n\n**Օրինակ․** `findMax([1, 3, 2]) → 3`',
      starterCode: 'function findMax(arr) {\n  // your code here\n}',
      testCode: 'if (findMax([1, 3, 2]) === 3 && findMax([-5, -2, -9]) === -2) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 90,
      difficulty: 'easy',
    },
    {
      title: 'Count Vowels',
      titleHy: 'Ձայնավորների հաշվում',
      description: 'Write a function `countVowels(str)` that returns the number of vowels in a string.\n\n**Example:** `countVowels("hello") → 2`',
      descriptionHy: 'Գրեք `countVowels(str)` ֆունկցիա, որը վերադարձնում է տողի մեջ ձայնավորների քանակը։\n\n**Օրինակ․** `countVowels("hello") → 2`',
      starterCode: 'function countVowels(str) {\n  // your code here\n}',
      testCode: 'if (countVowels("hello") === 2 && countVowels("xyz") === 0 && countVowels("AEIOU") === 5) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 100,
      difficulty: 'easy',
    },
    {
      title: 'Fibonacci',
      titleHy: 'Ֆիբոնաչչի',
      description: 'Write a function `fibonacci(n)` that returns the nth Fibonacci number (0-indexed).\n\n**Example:** `fibonacci(7) → 13`',
      descriptionHy: 'Գրեք `fibonacci(n)` ֆունկցիա, որը վերադարձնում է n-րդ Ֆիբոնաչչիի թիվը (0-ից սկսած)։\n\n**Օրինակ․** `fibonacci(7) → 13`',
      starterCode: 'function fibonacci(n) {\n  // your code here\n}',
      testCode: 'if (fibonacci(0) === 0 && fibonacci(1) === 1 && fibonacci(7) === 13) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 120,
      difficulty: 'medium',
    },
    {
      title: 'Palindrome Check',
      titleHy: 'Պալինդրոմի ստուգում',
      description: 'Write a function `isPalindrome(str)` that returns true if a string reads the same backward.\n\n**Example:** `isPalindrome("racecar") → true`',
      descriptionHy: 'Գրեք `isPalindrome(str)` ֆունկցիա, որը վերադարձնում է true, եթե տողը հակադարձ կարդալիս նույնն է։\n\n**Օրինակ․** `isPalindrome("racecar") → true`',
      starterCode: 'function isPalindrome(str) {\n  // your code here\n}',
      testCode: 'if (isPalindrome("racecar") === true && isPalindrome("hello") === false && isPalindrome("level") === true) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 130,
      difficulty: 'medium',
    },
    {
      title: 'Two Sum Indices',
      titleHy: 'Երկու թվերի գումար',
      description: 'Write a function `twoSum(arr, target)` that returns indices of two numbers whose sum equals target.\n\n**Example:** `twoSum([2, 7, 11, 15], 9) → [0, 1]`',
      descriptionHy: 'Գրեք `twoSum(arr, target)` ֆունկցիա, որը վերադարձնում է այն երկու թվերի ինդեքսները, որոնց գումարը հավասար է target-ին։\n\n**Օրինակ․** `twoSum([2, 7, 11, 15], 9) → [0, 1]`',
      starterCode: 'function twoSum(arr, target) {\n  // your code here\n}',
      testCode: 'const a = twoSum([2, 7, 11, 15], 9); const b = twoSum([3, 2, 4], 6); const okA = Array.isArray(a) && a.length === 2 && ((a[0] === 0 && a[1] === 1) || (a[0] === 1 && a[1] === 0)); const okB = Array.isArray(b) && b.length === 2 && ((b[0] === 1 && b[1] === 2) || (b[0] === 2 && b[1] === 1)); if (okA && okB) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 150,
      difficulty: 'medium',
    },
    {
      title: 'Chunk Array',
      titleHy: 'Զանգվածի բաժանում',
      description: 'Write a function `chunkArray(arr, size)` that splits an array into chunks of `size`.\n\n**Example:** `chunkArray([1,2,3,4,5], 2) → [[1,2],[3,4],[5]]`',
      descriptionHy: 'Գրեք `chunkArray(arr, size)` ֆունկցիա, որը բաժանում է զանգվածը `size` չափի կտորների։\n\n**Օրինակ․** `chunkArray([1,2,3,4,5], 2) → [[1,2],[3,4],[5]]`',
      starterCode: 'function chunkArray(arr, size) {\n  // your code here\n}',
      testCode: 'const out = chunkArray([1,2,3,4,5], 2); if (JSON.stringify(out) === JSON.stringify([[1,2],[3,4],[5]])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 160,
      difficulty: 'medium',
    },
    {
      title: 'Flatten One Level',
      titleHy: 'Մեկ մակարդակի հարթեցում',
      description: 'Write a function `flattenOneLevel(arr)` that flattens an array by one level only.\n\n**Example:** `flattenOneLevel([1, [2, 3], [4], 5]) → [1,2,3,4,5]`',
      descriptionHy: 'Գրեք `flattenOneLevel(arr)` ֆունկցիա, որը հարթեցնում է զանգվածը միայն մեկ մակարդակով։\n\n**Օրինակ․** `flattenOneLevel([1, [2, 3], [4], 5]) → [1,2,3,4,5]`',
      starterCode: 'function flattenOneLevel(arr) {\n  // your code here\n}',
      testCode: 'const out = flattenOneLevel([1, [2, 3], [4], 5]); if (JSON.stringify(out) === JSON.stringify([1,2,3,4,5])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 180,
      difficulty: 'medium',
    },
    {
      title: 'Debounce Function',
      titleHy: 'Debounce ֆունկցիա',
      description: 'Write a function `debounce(fn, delay)` that delays execution and only runs the last call.\n\n**Use case:** Preventing rapid, repeated function calls (e.g. search input).',
      descriptionHy: 'Գրեք `debounce(fn, delay)` ֆունկցիա, որը հետաձգում է կատարումը և գործարկում է միայն վերջին կանչը։\n\n**Օգտագործում․** Արագ, կրկնվող ֆունկցիայի կանչերի կանխարգելում (օրինակ՝ որոնման դաշտ)։',
      starterCode: 'function debounce(fn, delay) {\n  // your code here\n}',
      testCode: 'let count = 0; const inc = () => { count += 1; }; const d = debounce(inc, 40); d(); d(); d(); setTimeout(() => { if (count === 1) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); } }, 90);',
      xpReward: 220,
      difficulty: 'hard',
    },
    {
      title: 'Group By',
      titleHy: 'Խմբավորում բանալիով',
      description: 'Write a function `groupBy(arr, keyFn)` that groups array items by key function output.\n\n**Example:** `groupBy(["one","two","three"], (x) => x.length) → { 3: ["one","two"], 5: ["three"] }`',
      descriptionHy: 'Գրեք `groupBy(arr, keyFn)` ֆունկցիա, որը խմբավորում է զանգվածի տարրերը բանալի ֆունկցիայի արժեքով։\n\n**Օրինակ․** `groupBy(["one","two","three"], (x) => x.length) → { 3: ["one","two"], 5: ["three"] }`',
      starterCode: 'function groupBy(arr, keyFn) {\n  // your code here\n}',
      testCode: 'const out = groupBy(["one","two","three","four"], (x) => x.length); const ok = out[3] && out[3].length === 2 && out[4] && out[4].length === 1 && out[5] && out[5].length === 1; if (ok) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 260,
      difficulty: 'hard',
    },
    {
      title: 'Merge Intervals',
      titleHy: 'Միջակայքերի միավորում',
      description: 'Write a function `mergeIntervals(intervals)` that merges overlapping intervals.\n\n**Example:** `mergeIntervals([[1,3],[2,6],[8,10]]) → [[1,6],[8,10]]`',
      descriptionHy: 'Գրեք `mergeIntervals(intervals)` ֆունկցիա, որը միավորում է համընկնող միջակայքերը։\n\n**Օրինակ․** `mergeIntervals([[1,3],[2,6],[8,10]]) → [[1,6],[8,10]]`',
      starterCode: 'function mergeIntervals(intervals) {\n  // your code here\n}',
      testCode: 'const out = mergeIntervals([[1,3],[2,6],[8,10],[15,18]]); if (JSON.stringify(out) === JSON.stringify([[1,6],[8,10],[15,18]])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 300,
      difficulty: 'hard',
    },
    {
      title: 'Count Vowels',
      titleHy: 'Ձայնավորների հաշվում',
      description: 'Write a function `countVowels(str)` that returns the number of vowels (a, e, i, o, u) in the string, case-insensitive.\n\n**Example:** `countVowels("Hello World") → 3`',
      descriptionHy: 'Գրեք `countVowels(str)` ֆունկցիա, որը վերադարձնում է տողում ձայնավորների (a, e, i, o, u) քանակը՝ անկախ գրանցից։\n\n**Օրինակ․** `countVowels("Hello World") → 3`',
      starterCode: 'function countVowels(str) {\n  // your code here\n}',
      testCode: 'if (countVowels("Hello World") === 3 && countVowels("xyz") === 0 && countVowels("AEIOU") === 5) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 55,
      difficulty: 'easy',
    },
    {
      title: 'Palindrome Check',
      titleHy: 'Պալինդրոմի ստուգում',
      description: 'Write a function `isPalindrome(str)` that returns `true` if the string reads the same forwards and backwards (case-insensitive, letters only).\n\n**Example:** `isPalindrome("Racecar") → true`',
      descriptionHy: 'Գրեք `isPalindrome(str)` ֆունկցիա, որը վերադարձնում է `true`, եթե տողը կարդացվում է նույն կերպ առաջ ու հետ (անկախ գրանցից, միայն տառեր)։\n\n**Օրինակ․** `isPalindrome("Racecar") → true`',
      starterCode: 'function isPalindrome(str) {\n  // your code here\n}',
      testCode: 'if (isPalindrome("Racecar") === true && isPalindrome("hello") === false && isPalindrome("A") === true) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 80,
      difficulty: 'easy',
    },
    {
      title: 'Fibonacci',
      titleHy: 'Ֆիբոնաչի',
      description: 'Write a function `fib(n)` that returns the nth Fibonacci number (0-indexed, `fib(0) = 0`, `fib(1) = 1`).\n\n**Example:** `fib(10) → 55`',
      descriptionHy: 'Գրեք `fib(n)` ֆունկցիա, որը վերադարձնում է n-րդ Ֆիբոնաչիի թիվը (0-ից սկսած, `fib(0) = 0`, `fib(1) = 1`)։\n\n**Օրինակ․** `fib(10) → 55`',
      starterCode: 'function fib(n) {\n  // your code here\n}',
      testCode: 'if (fib(0) === 0 && fib(1) === 1 && fib(10) === 55 && fib(15) === 610) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 120,
      difficulty: 'medium',
    },
    {
      title: 'Capitalize Words',
      titleHy: 'Բառերի մեծատառով գրում',
      description: 'Write a function `capitalize(str)` that capitalizes the first letter of each word in the string.\n\n**Example:** `capitalize("hello world") → "Hello World"`',
      descriptionHy: 'Գրեք `capitalize(str)` ֆունկցիա, որը տողի յուրաքանչյուր բառի առաջին տառը դարձնում է մեծատառ։\n\n**Օրինակ․** `capitalize("hello world") → "Hello World"`',
      starterCode: 'function capitalize(str) {\n  // your code here\n}',
      testCode: 'if (capitalize("hello world") === "Hello World" && capitalize("a b c") === "A B C" && capitalize("") === "") { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 90,
      difficulty: 'easy',
    },
    {
      title: 'Two Sum',
      titleHy: 'Երկու թվերի գումար',
      description: 'Write a function `twoSum(nums, target)` that returns indices of the two numbers that add up to `target`. Assume exactly one solution exists.\n\n**Example:** `twoSum([2,7,11,15], 9) → [0,1]`',
      descriptionHy: 'Գրեք `twoSum(nums, target)` ֆունկցիա, որը վերադարձնում է երկու թվերի ինդեքսները, որոնց գումարը հավասար է `target`-ին։ Ենթադրվում է, որ գոյություն ունի ճիշտ մեկ լուծում։\n\n**Օրինակ․** `twoSum([2,7,11,15], 9) → [0,1]`',
      starterCode: 'function twoSum(nums, target) {\n  // your code here\n}',
      testCode: 'const r1 = twoSum([2,7,11,15], 9); const r2 = twoSum([3,2,4], 6); if (JSON.stringify(r1) === JSON.stringify([0,1]) && JSON.stringify(r2) === JSON.stringify([1,2])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 180,
      difficulty: 'medium',
    },
    {
      title: 'Flatten Array',
      titleHy: 'Զանգվածի հարթեցում',
      description: 'Write a function `flatten(arr)` that fully flattens a nested array into a single-level array.\n\n**Example:** `flatten([1, [2, [3, [4]]], 5]) → [1, 2, 3, 4, 5]`',
      descriptionHy: 'Գրեք `flatten(arr)` ֆունկցիա, որը ամբողջությամբ հարթեցնում է ներդրված զանգվածը մեկ մակարդակի զանգվածի։\n\n**Օրինակ․** `flatten([1, [2, [3, [4]]], 5]) → [1, 2, 3, 4, 5]`',
      starterCode: 'function flatten(arr) {\n  // your code here\n}',
      testCode: 'const r1 = flatten([1, [2, [3, [4]]], 5]); const r2 = flatten([[1,2],[3,4]]); if (JSON.stringify(r1) === JSON.stringify([1,2,3,4,5]) && JSON.stringify(r2) === JSON.stringify([1,2,3,4])) { console.log("Passed"); } else { console.log("Failed"); process.exit(1); }',
      xpReward: 200,
      difficulty: 'medium',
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
        c.titleHy,
        c.description,
        c.descriptionHy,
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
