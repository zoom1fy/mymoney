-- Composite indexes matching the desktop query access patterns.
CREATE INDEX idx_transaction_user_date_id ON "Transaction" (userId, transactionDate DESC, id DESC);
CREATE INDEX idx_transaction_user_type_date ON "Transaction" (userId, type, transactionDate);
CREATE INDEX idx_account_user_deleted ON "Account" (userId, isDeleted);
CREATE INDEX idx_category_user_archived ON "Category" (userId, isArchived);
