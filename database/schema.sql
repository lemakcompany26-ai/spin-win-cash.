CREATE TABLE IF NOT EXISTS game_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash TEXT NOT NULL UNIQUE,
    spin_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS game_spins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL UNIQUE
        REFERENCES game_sessions(id),
    prize_label TEXT NOT NULL,
    prize_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    segment_index INTEGER NOT NULL,
    result_status TEXT NOT NULL DEFAULT 'pending_verification',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_questions (
    id BIGSERIAL PRIMARY KEY,
    position INTEGER NOT NULL UNIQUE,
    question_text TEXT NOT NULL,
    options JSONB NOT NULL,
    correct_option_id TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_answers (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL
        REFERENCES game_sessions(id),
    question_id BIGINT NOT NULL
        REFERENCES quiz_questions(id),
    selected_option_id TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(session_id, question_id)
);

CREATE TABLE IF NOT EXISTS community_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL
        REFERENCES game_sessions(id),
    display_name VARCHAR(40) NOT NULL DEFAULT 'Visitor',
    message VARCHAR(500) NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payout_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL UNIQUE
        REFERENCES game_sessions(id),
    spin_id UUID NOT NULL UNIQUE
        REFERENCES game_spins(id),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) NOT NULL,
    whatsapp VARCHAR(30) NOT NULL,
    encrypted_details TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review',
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    provider_reference TEXT NOT NULL UNIQUE,
    session_id UUID REFERENCES game_sessions(id),
    amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL,
    status TEXT NOT NULL,
    raw_event JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_expiry
    ON game_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_spins_status
    ON game_spins(result_status);

CREATE INDEX IF NOT EXISTS idx_quiz_questions_active_position
    ON quiz_questions(active, position);

CREATE INDEX IF NOT EXISTS idx_quiz_answers_session
    ON quiz_answers(session_id);

CREATE INDEX IF NOT EXISTS idx_messages_status_created
    ON community_messages(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payout_status_created
    ON payout_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_events_session
    ON payment_events(session_id);
