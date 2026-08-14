[00:37, 13/04/2026] Mr Oluwadarasimi: ZeDI Identity
——

1. KYC FLOW (Core Verification Layer)

 Level 1 – Basic Account (Entry Tier)

Goal: Fast onboarding, minimal friction

Requirements:

* Phone Number (OTP verified)
* Email Address (OTP verified)
* NIN (validated via API where possible)
* ⁠use Name generated as account name 

Capabilities:

* Wallet creation
* Limited transactions (low caps)
* View-only + basic spend features

——

 Level 2 – Verified Identity (Standard Tier)

Goal: Confirm real-world identity

Requirements:
* Residential Address
* Address Verification (one of):

  * Utility Bill
  * Geo-location validation
* Date of Birth
* Next of Kin (Name + Phone – optional but recommended)

System Actions:

* Generate Unique User ID (UUID) for tree link
* Initiate risk scoring

Capabilities:

* Increased transaction limits
* Bill payments (ZeDI core feature)
* ⁠Tree  spending Activation
[00:38, 13/04/2026] Mr Oluwadarasimi: Level 3 – Full KYC (High Trust Tier)

Goal: Financial-grade identity

Requirements:

* BVN (validated)
* Government-issued ID (NIN slip, Passport, Driver’s License)
* Facial Verification:
  * Liveness (motion detection)
  * Face match with ID

Adaptive Checks:

* Occupation (optional, but recommended)

  * Work ID / Student ID / Business docs
  * Freelancers: provides platform/social verification
* PEP (Politically Exposed Person) screening

Capabilities:
* Full wallet functionality
* High transaction limits
* Access to advanced ZeDI services

——

 Level 4 – Enhanced Due Diligence (EDD)

Goal: Compliance for high-risk or high-volume users

*Triggered By:*

* Large transaction volumes
* Suspicious activity
* Regulatory thresholds

Requirements:
* Other Source of Funds
* Proof of Income / Business: physical verification.
* Enhanced AML checks
[00:38, 13/04/2026] Mr Oluwadarasimi: 2. USER PROFILING (Behavior & Personal Layer)

Goal: Personalization, intelligence, and better financial insights
(product-driven)

Data Points:
Pulled from kyc data, others are filled if not filled in kyc.
* Full Name
* Gender
* Date of Birth
* Occupation / Industry
* Income Range (user-declared)
* Spending Habits (auto-generated from usage): shows the habit of the user, and agent suggest better approach based on the financial goals and income levels.
* Financial Goals (Expense tracking, savings, investments, joint/personal budgeting)

System Intelligence:

* Spending patterns (categories, frequency)
* Behavioral scoring (risk + engagement)
* Personalized recommendations (budgets, bill reminders)

Use Cases:

* Smart dashboards
* Expense categorization
* Financial advice engine
——
[00:39, 13/04/2026] Mr Oluwadarasimi: 3. TREE LINK

Goal: Build a financial relationship network (a core differentiator)

Concept:
Users can connect their “financial identity” to others in structured relationships.

Connection Types:

* Family:
  * Parent: direct, grand, foster, guardian 
  * Sibling
  * Spouse

* Social:
  * Friend
  * Colleague

* Financial:
  * Landlord
  * Employer
  * Business Partner
  * Others: Education, and so on.

How It Works:

* User sends link request, or ask for user’s UUID
* Other party accepts
* Relationship is tagged + verified (multi-party confirmation)

Use Cases:

* Shared expenses (family bills, rent, utilities)
* Delegated payments
* Financial visibility within trusted circles
* ⁠joint budgeting for spouses and partners.
* Creditworthiness via network trust credit scoring potential)

Advanced Layer (Future_don’t yet implement):

* Trust scoring via network
* Group wallets / pooled funds
* Dependency mapping (who pays what)

——
[00:42, 13/04/2026] Mr Oluwadarasimi: 4. SECURITY OPTIONS (Protection Layer)

Goal: Secure accounts beyond basic KYC

Authentication:
* PIN (required)
* Biometric (Face ID / Fingerprint)
* Two-Factor Authentication (2FA via OTP or authenticator apps)
* ⁠Device settings: log out of device

Security email notifications:

* Login Alerts (new device/location detection)
* ⁠transaction alerts: Push, email, sms 
* Session Management (sign in and sign out frames)

Transaction Security:
* Transaction PIN / biometric confirmation
* Spending limits (user-defined + system-enforced)
* Suspicious activity alerts

Recovery Options:
* Email + Phone recovery
* Security questions (optional)
* Next of Kin-assisted recovery, but with user face verification

——
[00:45, 13/04/2026] Mr Oluwadarasimi: 5. SOCIAL LINKS (External Identity Layer)

Goal:*Extend identity verification + enable alternative trust signals

Supported Links:
* LinkedIn (professional identity)
* Twitter/X (public presence)
* Instagram (optional)
* Freelance platforms (Upwork, Fiverr, etc.)
* ⁠personal/business website

Verification Method:
* OAuth (secure login linking)
* consistency checks (name/photo match/business authentication means)
* Activity validation

Use Cases:
* Freelancer verification (important for ZeDI ecosystem)
* Reputation building
* lifestyle detection for Alternative credit scoring (future)
* ⁠Income validation 
——

HOW IT ALL CONNECTS (Important)
* KYC → proves who you are
* Profiling → understands how you behave
* Tree → shows who you’re connected to
* Security → protects everything 
* Social links → extends trust beyond ZeDI

——

 Strategic Advantage for ZeDI

By structuring it this way we are not just building compliance: we are  building a multi-layered financial identity system:
* Identity (KYC)
* Behavior (profiling)
* Network (tree)
* Reputation (social links)
* Protection (security)