import { Module } from "@nestjs/common";

import { ProfileModule } from "../profile/index.js";
import { ReadingGoalListEligibilityService } from "./application/reading-goal-list-eligibility.service.js";
import { ReadingGoalViewBuilder } from "./application/reading-goal-view.builder.js";
import { ReadingGoalBooksRepository } from "./infrastructure/reading-goal-books.repository.js";
import { ReadingGoalsRepository } from "./infrastructure/reading-goals.repository.js";

@Module({
  exports: [ReadingGoalListEligibilityService],
  imports: [ProfileModule],
  providers: [
    ReadingGoalListEligibilityService,
    ReadingGoalViewBuilder,
    ReadingGoalBooksRepository,
    ReadingGoalsRepository,
  ],
})
export class ReadingGoalEligibilityModule {}
