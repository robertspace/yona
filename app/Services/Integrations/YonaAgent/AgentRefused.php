<?php

namespace App\Services\Integrations\YonaAgent;

use RuntimeException;

/** Yona Agent đã nhận yêu cầu nhưng từ chối (tham số sai, chữ ký sai…): gửi lại y nguyên cũng vô ích. */
class AgentRefused extends RuntimeException {}
