-- Initial scenes (RF-51), without actions until real devices exist. As a migration it runs once
-- per database: a scene the user edits or deletes later is never restored.
INSERT INTO `scenes` (`id`, `name`, `actions`) VALUES
	('work', 'Trabalhar', '[]'),
	('play', 'Jogar', '[]'),
	('relax', 'Relaxar', '[]'),
	('all-off', 'Desligar tudo', '[]')
ON CONFLICT (`id`) DO NOTHING;
