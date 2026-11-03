<?php

// Một kho lưu trữ ngoài tương thích S3 (R2, S3…) dùng chung cho mọi disk ngoài:
// khoá, bucket, endpoint và tên miền công khai khai một lần, mỗi disk chỉ khác tiền tố.
$objectStorage = [
    'driver' => 's3',
    'key' => env('OBJECT_STORAGE_KEY'),
    'secret' => env('OBJECT_STORAGE_SECRET'),
    'region' => env('OBJECT_STORAGE_REGION', 'auto'),
    'bucket' => env('OBJECT_STORAGE_BUCKET'),
    'endpoint' => env('OBJECT_STORAGE_ENDPOINT'),
    'url' => env('OBJECT_STORAGE_URL'),
    'use_path_style_endpoint' => env('OBJECT_STORAGE_USE_PATH_STYLE_ENDPOINT', false),
    'visibility' => 'public',
    // Tệp đặt theo nội dung hoặc tên ngẫu nhiên, không bao giờ ghi đè: CDN cache vĩnh viễn được.
    'options' => ['CacheControl' => 'public, max-age=31536000, immutable'],
    'throw' => false,
    'report' => false,
];

$stickerObjectStorage = [...$objectStorage, 'root' => 'stickers'];

return [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => true,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        // Kho tệp ngoài, tiền tố `files` trong bucket. Khai env chưa làm đổi chỗ lưu:
        // chỉ đọc/ghi khi code chọn disk này.
        'objects' => [...$objectStorage, 'root' => 'files'],

        // Kho sticker: STICKERS_DISK_DRIVER=s3 chuyển sang kho ngoài dùng chung,
        // tiền tố `stickers` trong bucket; mặc định vẫn nằm trên đĩa.
        // Vị trí sticker trên kho ngoài, kể cả khi `stickers` còn chạy trên đĩa (lệnh chép dùng).
        'stickers_objects' => $stickerObjectStorage,

        'stickers' => env('STICKERS_DISK_DRIVER', 'local') === 's3'
            ? $stickerObjectStorage
            : [
                'driver' => 'local',
                'root' => storage_path('app/public/stickers'),
                'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage/stickers',
                'visibility' => 'public',
                'throw' => false,
                'report' => false,
            ],

        's3' => [
            'driver' => 's3',
            'key' => env('AWS_ACCESS_KEY_ID'),
            'secret' => env('AWS_SECRET_ACCESS_KEY'),
            'region' => env('AWS_DEFAULT_REGION'),
            'bucket' => env('AWS_BUCKET'),
            'url' => env('AWS_URL'),
            'endpoint' => env('AWS_ENDPOINT'),
            'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', false),
            'throw' => false,
            'report' => false,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];
