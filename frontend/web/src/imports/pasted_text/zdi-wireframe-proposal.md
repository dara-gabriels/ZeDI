# ZeDI UI/UX Wireframe Proposal

This is a design-only wireframe for the current ZeDI product direction.
It is based on the control-first product rule:

`Wallet -> Allocate -> Expense -> Spend`

and on the agent rules in `AGENT.md`:

- assist, never override
- show reasoning before automation
- make every automated action reversible where possible

## 1. Product Positioning

ZeDI should feel like:

- a disciplined money control app
- a guided financial operating system
- a calm assistant, not a loud fintech casino

The UX should communicate:

- clarity before motion
- purpose before spending
- trust before automation

## 2. Visual Direction

### Tone

- clean
- structured
- premium but not flashy
- serious enough for money, warm enough for everyday use

### Suggested palette

- Deep ink: `#101828`
- Sand white: `#FCFAF5`
- Forest green: `#1F7A59`
- Amber alert: `#C98900`
- Soft coral danger: `#C44949`
- Slate text: `#475467`
- Border: `#D0D5DD`

### Typography

- Headline: `Sora`
- Body/UI: `Manrope`
- Numeric balance emphasis: `IBM Plex Sans`

### Motion

- fast fades for state changes
- upward number count for balance updates
- slide-up sheet for allocate/spend actions
- no playful bouncing animations

## 3. Information Architecture

### Primary navigation

Use a 5-tab mobile nav:

1. Home
2. Expenses
3. Activity
4. Plans
5. Agent

### Secondary modules

Expose these from Home and Settings:

- Wallet
- Bills
- Spend Tree
- Savings
- Credit
- Security
- Notifications

## 4. Global UX Rules

- Wallet is visible everywhere, but cannot be used as a direct spend source.
- Spending always starts from an expense or a delegated allocation.
- Every risky action shows:
  - reason
  - impact
  - what happens next
- Agent suggestions must never look like forced actions.
- Auto actions must always show:
  - opt-in status
  - last action
  - undo or disable path

## 5. Mobile App Wireframe

### 5.1 Splash and Onboarding

#### Screen: Splash

```text
+--------------------------------------------------+
| ZeDI                                             |
| Assign money a purpose before you spend it       |
| [Loading state]                                  |
+--------------------------------------------------+
```

#### Screen: Intro Carousel

```text
+--------------------------------------------------+
| Page 1                                           |
| "You cannot spend from your wallet directly."    |
| Illustration: Wallet -> Categories -> Payment    |
| [Next]                                           |
|                                                  |
| Page 2                                           |
| "Every expense has rules and limits."            |
| [Next]                                           |
|                                                  |
| Page 3                                           |
| "ZeDI Agent helps, but never overrides you."     |
| [Create account] [Sign in]                       |
+--------------------------------------------------+
```

### 5.2 Auth

#### Screen: Sign Up

```text
+--------------------------------------------------+
| Create account                                   |
| Email                                            |
| First name                                       |
| Last name                                        |
| Date of birth                                    |
| Password                                         |
| [Create account]                                 |
| Link: Already have an account? Sign in           |
+--------------------------------------------------+
```

#### Screen: Sign In

```text
+--------------------------------------------------+
| Welcome back                                     |
| Email                                            |
| Password                                         |
| [Sign in]                                        |
| [Use biometric next time]                        |
+--------------------------------------------------+
```

### 5.3 Home Dashboard

#### Screen: Home

```text
+--------------------------------------------------+
| Good morning, Tolu           [Bell]   [Profile]  |
|--------------------------------------------------|
| Wallet Balance                                   |
| N 240,000                                        |
| Allocated: N 180,000   Unallocated: N 60,000     |
| [Fund Wallet] [Allocate Money]                   |
|--------------------------------------------------|
| This month at a glance                           |
| Spending rate   68%                              |
| Savings rate    12%                              |
| Bills due       3                                |
|--------------------------------------------------|
| Priority expenses                                |
| Food         N 32,000 left   [Spend]             |
| Transport    N 12,000 left   [Spend]             |
| Rent         N 80,000 left   [View]              |
|--------------------------------------------------|
| Agent insight                                    |
| "Food spend is rising this week. Move N 5,000?"  |
| [Review] [Dismiss]                               |
|--------------------------------------------------|
| Upcoming bills                                   |
| Internet due tomorrow    [Fund]                  |
| Netflix due in 3 days    [Enable auto-pay]       |
+--------------------------------------------------+
```

Purpose:

- show wallet as source
- show allocated vs unallocated money
- surface urgent actions
- keep agent suggestions visible but non-invasive

### 5.4 Wallet Module

#### Screen: Wallet Detail

```text
+--------------------------------------------------+
| Wallet                                           |
| Total balance       N 240,000                    |
| Unallocated         N 60,000                     |
| Allocated           N 180,000                    |
|--------------------------------------------------|
| [Fund wallet]                                    |
| [Auto-allocate incoming funds]                   |
|--------------------------------------------------|
| Funding history                                  |
| + N 50,000  Bank transfer    10:45 AM            |
| + N 25,000  Card top-up      Yesterday           |
|--------------------------------------------------|
| Allocation suggestions                           |
| Bills are underfunded by N 8,000                 |
| [Allocate now]                                   |
+--------------------------------------------------+
```

#### Screen: Fund Wallet Sheet

```text
+--------------------------------------------------+
| Fund wallet                                      |
| Amount                                           |
| Method: Bank transfer / Card / Bank link         |
| [Continue]                                       |
|                                                  |
| Helper text: Wallet money must be allocated      |
| before it can be spent.                          |
+--------------------------------------------------+
```

### 5.5 Expenses Module

#### Screen: Expenses List

```text
+--------------------------------------------------+
| Expenses                              [+ Create] |
| Search expense                                    |
| Filter: Active / Paused / Expired / Tree         |
|--------------------------------------------------|
| Food                                             |
| Balance N 32,000                                 |
| Daily limit N 8,000                              |
| Status Active                                    |
| [Spend] [Allocate]                               |
|--------------------------------------------------|
| Transport                                        |
| Balance N 12,000                                 |
| Daily limit N 4,000                              |
| [Spend] [Allocate]                               |
|--------------------------------------------------|
| Rent                                             |
| Balance N 80,000                                 |
| Total limit N 80,000                             |
| [View]                                           |
+--------------------------------------------------+
```

#### Screen: Create Expense

```text
+--------------------------------------------------+
| Create expense                                   |
| Name                                             |
| Icon                                             |
| Optional daily limit                             |
| Optional total limit                             |
| Optional duration                                |
| Optional monthly target                          |
| [Create expense]                                 |
+--------------------------------------------------+
```

#### Screen: Expense Detail

```text
+--------------------------------------------------+
| Food                               [Edit] [More] |
| Status: Active                                   |
| Balance: N 32,000                                |
| Daily limit: N 8,000                             |
| Total limit: N 60,000                            |
|--------------------------------------------------|
| Actions                                          |
| [Spend from expense] [Allocate more] [Pause]     |
|--------------------------------------------------|
| This week                                        |
| Spent today: N 4,500 / N 8,000                   |
| Spent this month: N 27,000                       |
|--------------------------------------------------|
| Transactions                                     |
| Grocery store    - N 5,000                       |
| Food transfer   + N 10,000                       |
+--------------------------------------------------+
```

### 5.6 Allocation Flow

#### Screen: Allocate Money

```text
+--------------------------------------------------+
| Allocate money                                   |
| From: Wallet                                     |
| Unallocated balance: N 60,000                    |
|--------------------------------------------------|
| Select expense                                   |
| [Food]                                           |
| Amount                                           |
| N 5,000                                          |
|--------------------------------------------------|
| System check                                     |
| Expense status: Active                           |
| After allocation wallet balance: N 55,000        |
| After allocation expense balance: N 37,000       |
| [Confirm allocation]                             |
+--------------------------------------------------+
```

Design note:

- pre-confirmation must show the before and after state
- if allocation hits any rule later, show why

### 5.7 Spend Flow

#### Screen: Spend Entry

```text
+--------------------------------------------------+
| Spend                                            |
| Amount                                           |
| Merchant / Description                           |
| Choose expense                                   |
| [Food v]                                         |
|--------------------------------------------------|
| Validation preview                               |
| Expense active                                   |
| Balance sufficient                               |
| Daily limit remaining: N 3,500                   |
| [Continue]                                       |
+--------------------------------------------------+
```

#### Screen: Spend Confirmation

```text
+--------------------------------------------------+
| Confirm payment                                  |
| Merchant: Shoprite                               |
| Amount: N 4,500                                  |
| Expense: Food                                    |
|--------------------------------------------------|
| ZeDI validation                                  |
| Balance: Pass                                    |
| Status: Pass                                     |
| Daily limit: Pass                                |
|--------------------------------------------------|
| After spend                                      |
| Expense balance becomes N 27,500                 |
| [Approve payment]                                |
+--------------------------------------------------+
```

#### Screen: Spend Failure

```text
+--------------------------------------------------+
| Cannot complete payment                          |
| Reason: Daily limit exceeded                     |
|--------------------------------------------------|
| Options                                          |
| [Choose another funded expense]                  |
| [Allocate more money]                            |
| [Close]                                          |
+--------------------------------------------------+
```

### 5.8 Activity / Ledger

#### Screen: Activity

```text
+--------------------------------------------------+
| Activity                                         |
| Filter: All / Funding / Allocation / Spend       |
|--------------------------------------------------|
| Today                                            |
| Wallet funded          + N 20,000                |
| Food allocated         - N 5,000 / + N 5,000     |
| Uber paid              - N 2,500                 |
|--------------------------------------------------|
| Yesterday                                        |
| Netflix paid            - N 4,000                |
+--------------------------------------------------+
```

Design note:

- every ledger event should map cleanly to product language
- show related entries as one grouped event where possible

### 5.9 Savings

#### Screen: Plans Tab, Savings Section

```text
+--------------------------------------------------+
| Plans                                            |
| Segments: Savings / Bills / Credit               |
|--------------------------------------------------|
| Travel fund                                      |
| Target N 300,000                                 |
| Progress 42%                                     |
| [Add money] [Lock rules]                         |
|--------------------------------------------------|
| Rent reserve                                     |
| Matures into expense on Jun 1                    |
| [View plan]                                      |
+--------------------------------------------------+
```

### 5.10 Bills

#### Screen: Bills

```text
+--------------------------------------------------+
| Bills                                            |
| Internet       Due tomorrow     Underfunded       |
| [Fund expense] [Enable auto-pay]                 |
|--------------------------------------------------|
| Netflix        Due in 3 days     Auto-pay off     |
| [Review]                                          |
|--------------------------------------------------|
| Agent detected subscriptions                      |
| Show detected merchant, confidence, suggestion    |
+--------------------------------------------------+
```

### 5.11 Spend Tree

#### Screen: Tree Overview

```text
+--------------------------------------------------+
| Spend Tree                                       |
| You control delegated spending                   |
|--------------------------------------------------|
| Child: Amaka                                     |
| Food allocation N 20,000                         |
| Remaining N 7,500                                |
| Status Active                                    |
| [Adjust] [Pause] [View activity]                 |
|--------------------------------------------------|
| [Create new allocation]                          |
+--------------------------------------------------+
```

#### Screen: Create Tree Allocation

```text
+--------------------------------------------------+
| Delegate spending                                |
| Select person                                    |
| Select parent expense                            |
| Set amount                                       |
| Set duration                                     |
| Set allowed spend frequency                      |
|--------------------------------------------------|
| Child cannot modify category or rules            |
| [Create allocation]                              |
+--------------------------------------------------+
```

### 5.12 Credit

#### Screen: Credit

```text
+--------------------------------------------------+
| Credit                                           |
| Available credit: Locked                         |
| Eligibility based on discipline score            |
|--------------------------------------------------|
| Why this matters                                 |
| ZeDI only offers credit after stable behavior    |
|--------------------------------------------------|
| [View eligibility factors]                       |
+--------------------------------------------------+
```

Design note:

- never make credit the main CTA on Home
- place it in Plans to reduce impulsive use

### 5.13 Agent Tab

#### Screen: Agent Center

```text
+--------------------------------------------------+
| ZeDI Agent                                       |
| Status: Enabled                                  |
| Mode: Suggest only                               |
|--------------------------------------------------|
| Suggested actions                                |
| Move N 5,000 to Food because weekly spend rose   |
| [Review] [Dismiss]                               |
|--------------------------------------------------|
| Automation permissions                           |
| [ ] Auto-allocate incoming funds                 |
| [ ] Auto-fund bills before due date              |
| [ ] Auto-pay verified services                   |
|--------------------------------------------------|
| Explainability                                   |
| Last action: None                                |
| Last reason shown: --                            |
|--------------------------------------------------|
| [Agent settings]                                 |
+--------------------------------------------------+
```

#### Screen: Agent Action Review

```text
+--------------------------------------------------+
| Review suggestion                                |
| Suggestion: Move N 5,000 to Food                 |
| Reason: Spend trend is 18% above weekly norm     |
| Impact: Wallet falls to N 55,000                 |
| Reversible: Yes                                  |
| [Approve] [Reject]                               |
+--------------------------------------------------+
```

### 5.14 Notifications

#### Screen: Notifications

```text
+--------------------------------------------------+
| Notifications                                    |
| Daily limit almost reached for Transport         |
| Food was funded automatically? Review details    |
| Internet bill due tomorrow                       |
| Tree child exceeded allowance attempt            |
+--------------------------------------------------+
```

### 5.15 Settings and Security

#### Screen: Settings

```text
+--------------------------------------------------+
| Settings                                         |
| Profile                                          |
| Security and biometrics                          |
| Transaction PIN                                  |
| Agent permissions                                |
| Notification preferences                         |
| Linked banks and cards                           |
| Support                                          |
+--------------------------------------------------+
```

## 6. Desktop / Admin Wireframe

Desktop should be a control console, not a stretched mobile layout.

### Screen: Desktop Dashboard

```text
+----------------------------------------------------------------------------------+
| Sidebar: Home / Expenses / Activity / Plans / Tree / Agent / Settings            |
|----------------------------------------------------------------------------------|
| Wallet panel        | Burn rate chart          | Upcoming bills                   |
|----------------------------------------------------------------------------------|
| Expense table with balances, limits, status, last activity                       |
|----------------------------------------------------------------------------------|
| Agent panel: insights, automation queue, reversals                               |
+----------------------------------------------------------------------------------+
```

Best use cases:

- power users
- finance operations
- household managers
- business/team budget controllers

## 7. Core Components

Design system should include:

- Balance card
- Expense tile
- Validation state chip
- Agent suggestion card
- Explainability accordion
- Before/after impact card
- Delegation card
- Ledger row
- Risk banner
- Confirmation bottom sheet

## 8. Key UX Copy Rules

Use language like:

- "Allocate money"
- "Spend from expense"
- "This action is allowed"
- "This action is blocked because..."
- "Suggested by ZeDI Agent"

Avoid language like:

- "Use wallet to pay"
- "Instant spend now"
- "Quick cash"

## 9. UX Edge Cases

Always design explicit states for:

- empty wallet
- no expenses created
- wallet funded but nothing allocated
- expense paused
- expense expired
- daily limit hit
- total limit hit
- delegated user blocked by parent rule
- agent suggestion rejected
- bill payment failed
- no credit eligibility

## 10. Recommended MVP Screen Order

If design starts in phases, this is the order:

1. Auth
2. Home
3. Wallet
4. Expenses list
5. Create expense
6. Allocate flow
7. Spend flow
8. Activity
9. Agent center
10. Bills
11. Savings
12. Spend tree

## 11. Product Summary

The ZeDI UI should never feel like a generic banking dashboard.

It should feel like:

- a financial control center
- a disciplined money planner
- an explainable assistant layer on top of strict spending rules

The most important UX principle is:

`show purpose before payment`
