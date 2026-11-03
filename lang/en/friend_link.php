<?php

// Friend link and QR code (/@username): the "My QR code" dialog on the Friends page and the page others open.

return [
    'MY_QR' => [
        'BUTTON' => 'My QR code',
        'TITLE' => 'Friend QR code',
        'DESCRIPTION' => 'Others scan the code with their phone camera or open the link to add you as a friend on Yona.',
        'QR_ALT' => 'Friend QR code of {name}',
        'SCAN_HINT' => 'Scan to add me on Yona',
        'COPY' => 'Copy link',
        'COPIED' => 'Friend link copied',
        'COPY_ERROR' => 'Could not copy. Select the link and copy it by hand.',
        'IMAGE_ERROR' => 'Could not create the QR image. Please try again.',
        'DOWNLOAD' => 'Download image',
        'SHARE' => 'Share',
        'SHARE_TEXT' => 'Add me as a friend on Yona',
        'NO_USERNAME' => 'Choose a @username first to get your friend QR code.',
    ],
    'PAGE' => [
        'TITLE' => '{name} (@{username})',
        'INVITE' => 'Add {name} as a friend to message, call and start groups together on Yona.',
        'ADD_FRIEND' => 'Add friend',
        'ACCEPT' => 'Accept friend request',
        'INCOMING' => '{name} sent you a friend request.',
        'REQUEST_SENT' => 'Friend request sent. Once {name} accepts, you will be friends.',
        'FRIENDS' => 'You and {name} are friends.',
        'MESSAGE' => 'Message',
        'SELF' => 'This is your friend link. Send the link or QR code to others so they can add you.',
        'OPEN_APP' => 'Open Yona',
        'SIGNUP' => 'Create an account to add friend',
        'LOGIN' => 'I already have an account',
        'GUEST_HINT' => 'After signing in you will come back to this page.',
        'NOT_FOUND_TITLE' => 'Person not found',
        'NOT_FOUND_DESC' => 'The link may be outdated or this person changed their @username. Ask them for a new link or QR code.',
        'BACK_HOME' => 'Back to home',
    ],
];
