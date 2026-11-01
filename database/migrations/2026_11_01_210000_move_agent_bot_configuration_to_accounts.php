<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $conflicts = DB::table('agent_bot_inboxes')->select('account_id')
            ->groupBy('account_id')->havingRaw('COUNT(DISTINCT agent_bot_id) > 1')->pluck('account_id');

        if ($conflicts->isNotEmpty()) {
            throw new RuntimeException('Cần chọn một bot cho các tài khoản trước khi chuyển cấu hình: '.$conflicts->implode(', '));
        }

        Schema::table('accounts', function (Blueprint $table) {
            $table->foreignId('agent_bot_id')->nullable()->constrained('agent_bots')->nullOnDelete();
        });
        Schema::table('inboxes', function (Blueprint $table) {
            $table->boolean('agent_bot_enabled')->default(false);
        });

        $bindings = DB::table('agent_bot_inboxes')->select('account_id')
            ->selectRaw('MIN(agent_bot_id) AS bot_id')->groupBy('account_id')->get();

        foreach ($bindings as $binding) {
            DB::table('accounts')->where('id', $binding->account_id)->update(['agent_bot_id' => $binding->bot_id]);
        }

        DB::table('inboxes')->whereIn('id', DB::table('agent_bot_inboxes')->where('status', 0)->select('inbox_id'))
            ->update(['agent_bot_enabled' => true]);
    }

    public function down(): void
    {
        Schema::table('inboxes', fn (Blueprint $table) => $table->dropColumn('agent_bot_enabled'));
        Schema::table('accounts', fn (Blueprint $table) => $table->dropConstrainedForeignId('agent_bot_id'));
    }
};
