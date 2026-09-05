CREATE TABLE `dashboard_metric_snapshots` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`atRisk` int NOT NULL,
	`recovered` int NOT NULL,
	`activeCases` int NOT NULL,
	`recoveryRate` int NOT NULL,
	`capturedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `dashboard_metric_snapshots_id` PRIMARY KEY(`id`)
);
