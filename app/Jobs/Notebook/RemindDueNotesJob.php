<?php

namespace App\Jobs\Notebook;

use App\Jobs\ApplicationJob;
use App\Models\Note;
use App\Services\Notebook\NoteReminders;

class RemindDueNotesJob extends ApplicationJob
{
    public const BATCH_SIZE = 100;

    public function __construct()
    {
        $this->onQueue('low');
    }

    public function handle(NoteReminders $reminders): void
    {
        $reminders->due()
            ->with('user')
            ->chunkById(self::BATCH_SIZE, fn ($notes) => $notes->each(fn (Note $note) => $reminders->remind($note)));
    }
}
