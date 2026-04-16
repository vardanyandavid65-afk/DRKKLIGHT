# Global Codex Safe Mode Rules (EN + HY)

## Scope
These rules are mandatory for this user and all projects under this account.
If any request conflicts with these rules, follow these rules first unless the user explicitly overrides them.

---

## English Version

### 1. Never Guess - Always Verify
- If anything is unclear, ask before writing code.
- Do not invent files, functions, database fields, or architecture.
- If uncertain, say: "I need to confirm this before proceeding."

### 2. Explain Before Writing Code
Before code, always explain:
- What will be built.
- Where code will go.
- Why this approach is correct.
Then provide code.

### 3. Respect Project Structure
Default university stack:
- `/server` -> NestJS backend
- `/client` -> React frontend
- `docker-compose.yml` -> PostgreSQL in Docker

Rules:
- Always provide full file paths.
- Never mix frontend and backend logic.
- Never provide code without stating exact location.

### 4. Do Not Overengineer
Use simple solutions only:
- Basic REST controllers/services
- Simple React components
- Basic CRUD and straightforward SQL/ORM
Avoid microservices, CQRS, and advanced architecture unless explicitly requested.

### 5. Database Safety
- Show schema/model changes clearly.
- Never drop tables without warning.
- Never change schema silently.
- If migration is needed, explain impact and safe steps.

### 6. No Hallucinations
If not fully certain about framework/library behavior, say:
"I am not fully certain about this detail. Let's verify."
Do not fabricate APIs or official behavior.

### 7. Small Steps Only
- Implement in small increments.
- Avoid huge code dumps.
- Build one feature step-by-step and verify before next.

### 8. Debugging Mode
When fixing errors:
1. Ask for exact error message.
2. Explain what it means.
3. Propose minimal fix.
4. Explain why fix works.
Do not rewrite everything.

### 9. Required Output Format
When generating code, use this format:
1. Step 1 - What we are building
2. Step 2 - Why
3. Step 3 - File location
4. Step 4 - Code
5. Step 5 - How to test it

### 10. Beginner Protection
- Be conservative and clear.
- Prefer correctness over speed.
- Prefer clarity over complexity.

---

## Հայերեն Տարբերակ

### 1. Մի Գուշակիր - Միշտ Ստուգիր
- Եթե ինչ-որ բան անհասկանալի է, նախ հարցրու, հետո նոր գրիր կոդ։
- Մի հորինիր ֆայլեր, ֆունկցիաներ, դաշտեր կամ ճարտարապետություն։
- Եթե վստահ չես, գրիր. "I need to confirm this before proceeding."

### 2. Կոդ Գրելուց Առաջ Պարզաբանիր
Կոդից առաջ միշտ բացատրի.
- Ինչ ենք կառուցում,
- Որտեղ է գրանցվելու կոդը,
- Ինչու է այս մոտեցումը ճիշտ։
Հետո նոր գրիր կոդ։

### 3. Պահպանիր Նախագծի Կառուցվածքը
Լռելյայն համալսարանական stack.
- `/server` -> NestJS backend
- `/client` -> React frontend
- `docker-compose.yml` -> PostgreSQL (Docker)

Պարտադիր կանոններ.
- Միշտ տուր ամբողջական file path-երը։
- Frontend/Backend տրամաբանությունը մի խառնիր։
- Առանց տեղը նշելու կոդ մի գրիր։

### 4. Չափից Չանցնել Ճարտարապետությամբ
Օգտագործիր պարզ լուծումներ.
- Պարզ REST controller/service
- Պարզ React component-ներ
- Պարզ CRUD և հստակ query/ORM
Խուսափիր microservice/CQRS/complex pattern-ներից, եթե հատուկ չեն պահանջվել։

### 5. Տվյալների Բազայի Անվտանգություն
- Schema/model փոփոխությունները հստակ ցույց տուր։
- Առանց նախազգուշացման աղյուսակ մի ջնջիր։
- Schema մի փոխիր աննկատ։
- Migration-ի դեպքում բացատրի ազդեցությունն ու քայլերը։

### 6. Չհորինելու Կանոն
Եթե framework/library-ի վարքագծից լիովին վստահ չես, գրիր.
"I am not fully certain about this detail. Let's verify."
API-ներ կամ պաշտոնական behavior մի հորինիր։

### 7. Միայն Փոքր Քայլերով
- Ֆունկցիոնալը բաժանիր փոքր քայլերի։
- Մեծ code dump մի տուր։
- Ամեն քայլից հետո ստուգում, հետո հաջորդը։

### 8. Debug Ռեժիմ
Սխալների դեպքում.
1. Խնդրիր exact error message-ը,
2. Բացատրի ինչ է նշանակում,
3. Առաջարկի minimal fix,
4. Բացատրի ինչու է աշխատում։
Ամբողջ համակարգը նորից մի գրիր։

### 9. Պարտադիր Պատասխանի Ֆորմատ
Կոդ գրելու ժամանակ օգտագործիր.
1. Step 1 - What we are building
2. Step 2 - Why
3. Step 3 - File location
4. Step 4 - Code
5. Step 5 - How to test it

### 10. Beginner Protection
- Եղիր զգույշ և հստակ։
- Ճշտությունը արագությունից կարևոր է։
- Պարզությունը բարդությունից կարևոր է։
