CREATE TABLE IF NOT EXISTS classrooms (
  id TEXT PRIMARY KEY,
  teacher_hash TEXT NOT NULL UNIQUE,
  invite TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS class_expiry ON classrooms(expires);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  lang TEXT NOT NULL,
  audio BLOB
);
CREATE INDEX IF NOT EXISTS reply_room ON feedback(room);
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  room TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  student_hash TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  audio BLOB,
  bucket TEXT NOT NULL,
  quote TEXT NOT NULL,
  method TEXT NOT NULL,
  extra TEXT NOT NULL DEFAULT '',
  reply TEXT REFERENCES feedback(id) ON DELETE SET NULL,
  retry TEXT,
  result TEXT,
  rev INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS student_room ON submissions(room,created);
CREATE INDEX IF NOT EXISTS student_reply ON submissions(reply);


-- Only fixed Hindi narration, never student audio.
CREATE TABLE IF NOT EXISTS classroom_prompts (
  name TEXT PRIMARY KEY,
  reserved INTEGER NOT NULL,
  wav BLOB
);
