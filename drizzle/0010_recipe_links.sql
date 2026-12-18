CREATE TABLE `recipe_links` (
	`source_recipe_id` text NOT NULL,
	`target_recipe_id` text NOT NULL,
	PRIMARY KEY(`source_recipe_id`, `target_recipe_id`),
	FOREIGN KEY (`source_recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "recipe_links_no_self_link" CHECK("recipe_links"."source_recipe_id" <> "recipe_links"."target_recipe_id")
);
--> statement-breakpoint
CREATE INDEX `recipe_links_target_idx` ON `recipe_links` (`target_recipe_id`);
