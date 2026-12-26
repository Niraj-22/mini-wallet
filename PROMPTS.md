# Prompt log

Tool: Claude Code (Claude Opus 5.6). Prompts are verbatim; outcomes are short notes.

## 1. The assignment

> Build a small wallet app for 4 seeded users: Asha (u1), Ravi (u2), Meena (u3), Kiran (u4). Each starts with ₹1,000.00.
> Backend
> GET /api/users returns all 4 users with id, name and balance.
> POST /api/transfers with { fromUserId, toUserId, amount } moves money and returns 201 with the transfer. amount is a JSON number in rupees with at most 2 decimals.
> Reject bad requests without changing any balance: invalid amount or same sender and receiver → 400. Unknown user → 404. Not enough balance → 422.
> Every transfer request carries an Idempotency-Key header. The same key sent again returns the first response and moves no money. Missing key → 400.
> GET /api/users/:id/transactions returns that user’s transfers, newest first, each marked sent or received.
> Frontend
> An “Acting as” dropdown at the top, a list of all balances, and a Send form (receiver, amount). We will open two tabs acting as different users.
> The current user’s transaction history, and balances in other tabs update within 3 seconds without reloading. Polling is fine; SSE or WebSocket is a bonus.
> The total of all balances must always be ₹4,000.00. In-memory storage is fine. Use any AI tool. Keep your prompt log.
>
> before starting anything pick the right stack depending on the apps specifications also list down the key edge cases about this and possibilities that can break this application create a spec file first grill me around this create a decision log md file which will note down all the key decisions we took with the trade offs and begin

**Outcome:** Claude recommended a stack, listed 13 ways the app could break, and asked eight questions in two rounds.

| Question | Answer |
|---|---|
| Which stack? | TypeScript: Express + React |
| Same key, different body? | Replay the first response |
| Same key after a 422? | Replay the 422 |
| How do other tabs update? | SSE with polling fallback |
| What if the reply to a send is lost? | Lock the form, offer Retry |
| Where does a tab remember its user? | In the URL, `?user=u2` |
| What goes in the prompt log? | Prompts and outcomes |
| Version control? | Local repository, a commit per step |

Claude then wrote a first plan. It was not approved; the next prompt followed.

## 2. Raising the bar

> Build a polished, production-quality mini wallet application based on the provided assignment.
>
> Before coding, carefully understand all requirements and plan a clean, scalable folder structure with proper separation of concerns. Follow SOLID principles, clean architecture, reusable components, modular code, consistent naming conventions, and maintainable patterns.
>
> Implement every backend and frontend requirement accurately, with special attention to secure money transfers, atomic balance updates, idempotency, input validation, error handling, and data consistency.
>
> Go beyond the basic requirements wherever practical:
> - Add live balance and transaction updates across multiple browser tabs.
> - Implement robust edge-case handling and meaningful API responses.
> - Add loading states, skeletons, toast notifications, empty states, and helpful error messages.
> - Include meaningful automated tests.
> - Document the architecture and important implementation decisions.
> - Maintain a prompt log documenting AI assistance.
>
> **UI/UX is a major priority.** Create a premium fintech-style interface with excellent visual hierarchy, beautiful typography, thoughtful spacing, subtle animations, responsive layouts, polished transaction cards, attractive balance displays, and intuitive interactions. Avoid generic AI-generated dashboard aesthetics. Make it feel like a real, professionally designed banking product.
>
> Think through the architecture before implementation, keep the code clean, and ensure every assignment requirement works end-to-end. Do not leave placeholder functionality or incomplete features. Test the complete application before considering it finished.

**Outcome:** A second plan with a layered architecture, wider tests, and an interface built around one shared ₹4,000. The owner approved it.

## 3. Working in parallel

> Since this is a time-sensitive assignment, prioritize parallel execution and speed without compromising code quality.
>
> Spawn multiple specialized subagents and divide the work into independent tasks:
> - Agent 1: Backend architecture, APIs, validation, transfer logic and idempotency.
> - Agent 2: Frontend UI/UX, dashboard, wallet and transaction components.
> - Agent 3: Automated tests, edge cases, API integration and verification.
> - Main agent: Coordinate subagents, establish shared interfaces/contracts, integrate everything and resolve conflicts.
>
> Follow a strict Test-Driven Development (TDD) approach:
> 1. Write tests before implementing functionality.
> 2. Implement the minimum code required to pass tests.
> 3. Refactor while keeping all tests green.
> 4. Run integration and end-to-end tests after merging.
>
> Work on independent modules in parallel wherever possible. Avoid conflicting file modifications. Define API contracts and shared data structures early.
>
> Prioritize core functionality first, then UI polish and bonus features. Do not waste time overengineering.
>
> Continuously run tests, catch integration issues early, and ensure the final application works end-to-end.
>
> **Important:** Do not just describe the plan. Start spawning subagents and executing the implementation immediately. Keep me updated on completed tasks, failing tests, and integration progress.

> remove the co authored attribution from the commits

> spawn the three subagents right now parralely and speed up

**Outcome:** The main agent froze `shared/contracts.ts`, the `createWalletApp()` signature and the accessible names used by the interface. Three agents then worked at the same time in separate folders. The attribution line was removed from the existing commits and left out of later ones.

The agents finished with:

- **Backend:** all endpoints, with 82 unit tests.
- **Frontend:** the full interface, with 82 client tests.
- **Tests:** 95 API tests and 12 browser tests.

## 4. Review and demo

> give me a progress update on all three agents

> give me an update on the frontend and test agents

> run the browser tests and show me the screenshots

> I want to start the demonstartion run the application and let me know the port number

**Outcome:** The main agent reviewed the code and screenshots. An early build had a balance bar that did not fill the page, which the frontend agent had already fixed in newer code. The review also found notifications covering transaction amounts, and the frontend agent moved them. The app was then served on port 3000 for the demo.

> it is finished now go ahead and commit everything and let me know the repo name I should add on github and add that remote over here

**Outcome:** The final build passed 259 unit, API and client tests and 12 browser tests. Status codes, a replay and two parallel sends were also checked with `curl`. The screenshots were retaken and everything was committed.

## 5. Push and hosting

> yes do it and tell me can we deploy this for free?

**Outcome:** The first version was pushed to GitHub. Claude recommended Render, and warned that in-memory balances would reset there.

## 6. A real database

> before we push and deploy lets replace the in memory with actual database and now since the time constraint is gone we can improve the codebase identify the key points which can help us improve this in short term priority

**Outcome:** Claude listed six improvements in priority order and asked two questions.

| Question | Answer |
|---|---|
| Which database? | Postgres on Neon |
| How much of the list? | Items 1 to 5; paged history later |

> Hey bro, I will be away for few hours. [...] You go on, continue with all the testing flow of this and add the database, test it out, and once it is completed, if you still found any few pointers which can improve the code base, perform that, but just make sure you have a log of it mentioned somewhere that we have added this thing earlier, it was like this, and why we took that decision. [...]

(Shortened: the rest covered which actions Claude could approve by itself.)

**Outcome:** The wallet moved to Postgres on the `feat/postgres` branch. Changes are explained in [IMPROVEMENTS.md](IMPROVEMENTS.md). Nothing was deployed.
