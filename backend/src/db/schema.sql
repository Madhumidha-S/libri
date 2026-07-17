-- Run: psql -U library_user -d library_db -f schema.sql

CREATE TYPE user_role AS ENUM ('student', 'librarian');
CREATE TYPE borrow_status AS ENUM ('borrowed', 'returned', 'overdue');

-- ─── USERS ───
CREATE TABLE users (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(120) NOT NULL,
    email           VARCHAR(160) UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    role            user_role NOT NULL DEFAULT 'student',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── BOOKS ───
CREATE TABLE books (
    id                  SERIAL PRIMARY KEY,
    title               VARCHAR(255) NOT NULL,
    author              VARCHAR(255) NOT NULL,
    published_year      INTEGER,
    category            VARCHAR(100),
    total_quantity      INTEGER NOT NULL DEFAULT 1 CHECK (total_quantity >= 0),
    available_quantity  INTEGER NOT NULL DEFAULT 1 CHECK (available_quantity >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── BORROWS ───
CREATE TABLE borrows (
    id              SERIAL PRIMARY KEY,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    book_id         INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    borrow_date     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_date        TIMESTAMPTZ NOT NULL,
    return_date     TIMESTAMPTZ,
    status          borrow_status NOT NULL DEFAULT 'borrowed',
    fine_amount     NUMERIC(10,2) NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── INDEXES ───
CREATE INDEX idx_borrows_user    ON borrows(user_id);
CREATE INDEX idx_borrows_book    ON borrows(book_id);
CREATE INDEX idx_borrows_status  ON borrows(status);
CREATE INDEX idx_users_email     ON users(email);