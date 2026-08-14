-- AlterTable: add user preference for savings maturity payout destination
ALTER TABLE "savings_plans" ADD COLUMN "payout_to_wallet" BOOLEAN NOT NULL DEFAULT false;

-- AlterEnum: add the new agent suggestion type used to recommend linking a
-- savings plan to an expense before it matures
ALTER TYPE "AgentSuggestionType" ADD VALUE 'LINK_SAVINGS_EXPENSE';
