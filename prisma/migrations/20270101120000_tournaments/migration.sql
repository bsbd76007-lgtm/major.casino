-- Tournaments and draws move from code into the database so an admin can add
-- and reschedule them. Idempotent: existing rows are never overwritten.
CREATE TABLE IF NOT EXISTS "Tournament" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'leaderboard',
  "nameEn" TEXT NOT NULL,
  "nameRu" TEXT NOT NULL,
  "prizeEn" TEXT NOT NULL,
  "prizeRu" TEXT NOT NULL,
  "ledeEn" TEXT NOT NULL DEFAULT '',
  "ledeRu" TEXT NOT NULL DEFAULT '',
  "winners" INTEGER NOT NULL DEFAULT 1,
  "minWager" DECIMAL(18,8) NOT NULL DEFAULT 1,
  "period" TEXT,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "image" BYTEA,
  "imageAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Tournament_pkey" PRIMARY KEY ("id")
);

INSERT INTO "Tournament"
  ("id", "kind", "nameEn", "nameRu", "prizeEn", "prizeRu", "ledeEn", "ledeRu", "winners", "minWager", "period", "startsAt", "endsAt", "createdAt")
VALUES
  ('car', 'leaderboard', 'Car Tournament', 'Турнир на автомобиль', 'Sports car', 'Спорткар',
   'A sports car for the top player of the calendar quarter.', 'Спорткар для лучшего игрока календарного квартала.',
   1, 2000000, 'quarter', NULL, NULL, '2026-01-01 00:00:01'),
  ('macbook', 'leaderboard', 'MacBook Tournament', 'Турнир на MacBook', 'MacBook Pro', 'MacBook Pro',
   'A MacBook Pro for the top player of the calendar month.', 'MacBook Pro для лучшего игрока календарного месяца.',
   1, 150000, 'month', NULL, NULL, '2026-01-01 00:00:02'),
  ('iphone', 'leaderboard', 'iPhone Tournament', 'Турнир на iPhone', 'iPhone Duo 1TB', 'iPhone Duo 1 ТБ',
   'An iPhone Duo 1TB for each of the top three players of the calendar month.', 'iPhone Duo 1 ТБ каждому из трёх лучших игроков календарного месяца.',
   3, 60000, 'month', NULL, NULL, '2026-01-01 00:00:03'),
  ('urus', 'draw', 'Urus giveaway', 'Розыгрыш Urus', 'Lamborghini Urus', 'Lamborghini Urus', '', '',
   1, 1, NULL, '2026-10-29 00:00:00', '2026-12-31 20:00:00', '2026-01-01 00:00:04'),
  ('mega', 'draw', 'Mega draw', 'Мега-розыгрыш', '$500,000', '$500 000', '', '',
   1, 1, NULL, '2027-01-01 00:00:00', '2027-03-31 20:00:00', '2026-01-01 00:00:05')
ON CONFLICT ("id") DO NOTHING;
