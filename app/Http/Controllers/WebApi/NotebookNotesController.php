<?php

namespace App\Http\Controllers\WebApi;

use App\Http\Controllers\Controller;
use App\Http\Resources\NoteResource;
use App\Models\Account;
use App\Models\Note;
use App\Models\User;
use App\Services\Notebook\Notebook;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

// Sổ tay: lịch theo khoảng ngày, danh sách chưa có ngày, tin đã ghim của một hội thoại.
class NotebookNotesController extends Controller
{
    public function __construct(private readonly Notebook $notebook) {}

    public function index(Request $request, Account $account): JsonResponse
    {
        $range = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after:from'],
        ]);
        $from = $this->moment($range['from']);
        $to = $this->moment($range['to']);
        abort_if($from->diffInDays($to) > Notebook::MAX_RANGE_DAYS, 422, 'Range too long');

        return $this->listed($this->notebook->between($account, $this->user($request), $from, $to));
    }

    public function undated(Request $request, Account $account): JsonResponse
    {
        return $this->listed($this->notebook->undated($account, $this->user($request)));
    }

    public function pinned(Request $request, Account $account, int $conversationId): JsonResponse
    {
        $conversation = $this->fetchConversationForUser($request, $account, $conversationId);

        return $this->listed($this->notebook->pinnedIn($conversation, $this->user($request)));
    }

    public function store(Request $request, Account $account): JsonResponse
    {
        $validated = $request->validate([
            ...$this->noteRules(),
            'content' => ['required', 'string', 'max:5000'],
            'conversation_id' => ['nullable', 'integer'],
            'message_id' => ['nullable', 'integer', 'required_with:conversation_id'],
        ]);

        $conversation = isset($validated['conversation_id'])
            ? $this->fetchConversationForUser($request, $account, (int) $validated['conversation_id'])
            : null;
        $message = $conversation?->visibleMessages()->findOrFail($validated['message_id']);

        $note = $this->notebook->write($account, $this->user($request), $this->noteAttributes($validated), $conversation, $message);

        return response()->json((new NoteResource($note))->resolve(), 201);
    }

    public function update(Request $request, Account $account, int $noteId): JsonResponse
    {
        $validated = $request->validate([
            ...$this->noteRules(),
            'content' => ['sometimes', 'string', 'max:5000'],
            'completed' => ['sometimes', 'boolean'],
        ]);

        $note = $this->notebook->revise($this->notebook->find($account, $this->user($request), $noteId), $this->noteAttributes($validated));

        return response()->json((new NoteResource($note))->resolve());
    }

    public function destroy(Request $request, Account $account, int $noteId): JsonResponse
    {
        $this->notebook->erase($this->notebook->find($account, $this->user($request), $noteId));

        return response()->json(null, 200);
    }

    /** @return array<string, list<mixed>> */
    private function noteRules(): array
    {
        return [
            'starts_at' => ['sometimes', 'nullable', 'date'],
            'due_at' => ['sometimes', 'nullable', 'date'],
            'all_day' => ['sometimes', 'boolean'],
            'pinned' => ['sometimes', 'boolean'],
            'color' => ['sometimes', 'nullable', Rule::in(Note::COLORS)],
            'attachments' => ['sometimes', 'array', 'max:'.Note::MAX_ATTACHMENTS],
            // Mỗi phần tử là id tệp đã gắn (số) hoặc tham chiếu tệp vừa tải lên (chuỗi đã ký).
            'attachments.*' => [function (string $attribute, mixed $value, \Closure $fail) {
                if (! is_int($value) && (! is_string($value) || $value === '' || is_numeric($value))) {
                    $fail('Invalid attachment');
                }
            }],
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function noteAttributes(array $validated): array
    {
        $attributes = array_intersect_key($validated, array_flip(['content', 'all_day', 'pinned', 'completed', 'color', 'attachments']));

        foreach (['starts_at', 'due_at'] as $moment) {
            if (array_key_exists($moment, $validated)) {
                $attributes[$moment] = $validated[$moment] === null ? null : $this->moment($validated[$moment]);
            }
        }

        return $attributes;
    }

    /** @param  Collection<int, mixed>  $notes */
    private function listed(Collection $notes): JsonResponse
    {
        return response()->json(['payload' => NoteResource::collection($notes)->resolve()]);
    }

    // Giờ người dùng gửi kèm múi giờ máy họ; DB lưu theo múi giờ của ứng dụng.
    private function moment(string $value): Carbon
    {
        return Carbon::parse($value)->setTimezone(config('app.timezone'));
    }

    private function user(Request $request): User
    {
        /** @var User */
        return $request->user();
    }
}
