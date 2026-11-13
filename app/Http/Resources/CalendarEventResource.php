<?php

namespace App\Http\Resources;

use App\Models\CalendarEvent;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CalendarEvent */
class CalendarEventResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'calendar_id' => $this->calendar_id,
            'title' => $this->title,
            'description' => $this->description,
            'location' => $this->location,
            'starts_at' => $this->starts_at->toIso8601String(),
            'ends_at' => $this->ends_at->toIso8601String(),
            'all_day' => $this->all_day,
            'recurring' => $this->recurring_event_id !== null,
            'status' => $this->status,
            'color' => $this->color,
            'conference_url' => $this->conference_url,
            'organizer_email' => $this->organizer_email,
            'attendees' => $this->attendees,
            'self_response' => $this->self_response,
            'reminders' => $this->reminders,
            'busy' => $this->busy,
            'completed_at' => $this->completed_at?->toIso8601String(),
            'editable' => $this->editable(),
            'can_respond' => $this->canRespond(),
        ];
    }
}
