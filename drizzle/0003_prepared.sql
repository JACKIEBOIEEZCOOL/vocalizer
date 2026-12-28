CREATE TABLE IF NOT EXISTS prepared_replies (
  room TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL,
  reply TEXT NOT NULL UNIQUE REFERENCES feedback(id) ON DELETE CASCADE,
  PRIMARY KEY(room, bucket)
);
