CREATE TABLE `audit_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caseId` int NOT NULL,
	`userId` int NOT NULL,
	`eventType` varchar(64) NOT NULL,
	`message` text NOT NULL,
	`outcome` varchar(64),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `recovery_actions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caseId` int NOT NULL,
	`userId` int NOT NULL,
	`actionType` varchar(64) NOT NULL,
	`outcome` varchar(64) NOT NULL,
	`note` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `recovery_actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `recovery_cases` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`paymentId` varchar(64) NOT NULL,
	`customerName` varchar(128) NOT NULL,
	`customerEmail` varchar(320) NOT NULL,
	`amount` int NOT NULL,
	`currency` varchar(8) NOT NULL DEFAULT 'INR',
	`declineReason` varchar(64) NOT NULL,
	`declineDetail` text,
	`recoverability` int NOT NULL,
	`status` enum('new','in_progress','recovered','written_off') NOT NULL DEFAULT 'new',
	`recommendedAction` varchar(128) NOT NULL,
	`metadata` text,
	`failedAt` timestamp NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `recovery_cases_id` PRIMARY KEY(`id`),
	CONSTRAINT `recovery_cases_paymentId_unique` UNIQUE(`paymentId`)
);
