<?php

return [
    'LOADING' => 'Fetching conversations',
    'LOAD_MORE_CONVERSATIONS' => 'Load more conversations',
    'EOF' => 'All conversations loaded 🎉',
    'LIST' => [
        404 => 'There are no active conversations in this group.',
        // Yona: empty list explains WHY it is empty and points at the tab that has work.
        'NONE_ASSIGNED_TO_ME' => 'No conversation is assigned to you.',
        'NONE_UNASSIGNED' => 'Every conversation already has an assignee.',
        'VIEW_UNASSIGNED' => 'View {count} unassigned',
        'VIEW_ALL' => 'View all {count} conversations',
    ],
    'FAILED_TO_SEND' => 'Failed to send',
    'FETCH_ERROR' => 'Couldn\'t load conversations. Please try again.',
    'TAB_HEADING' => 'Conversations',
    'MENTION_HEADING' => 'Mentions',
    'UNATTENDED_HEADING' => 'Unattended',
    // Yona: the list search box only narrows the list in view; the sidebar box searches everything.
    'SEARCH' => [
        'INPUT' => 'Search conversations',
        'LABEL' => 'Search conversations in this list',
        'CLEAR' => 'Clear search',
        'COMPOSE' => 'New message',
        'NO_RESULTS' => 'No conversation in this list matches “{query}”.',
        'TOO_SHORT' => 'Type at least 2 characters to search.',
        'CONTACTS_HEADING' => 'People',
        'CONVERSATIONS_HEADING' => 'Conversations',
    ],
    'FILTER_ALL' => 'All',
    'SELECTION_MODE' => [
        'START' => 'Select conversations',
        'EXIT' => 'Exit selection',
    ],
    'MORE_ACTIONS' => 'More actions',
    // Quick filter panel of the list column (chips apply at once) and the active-filter chip row under the tabs.
    'FILTER_PANEL' => [
        'BUTTON' => 'Filter conversations',
        'BUTTON_ACTIVE' => 'Filter conversations, {count} filters on',
        'TITLE' => 'Filter conversations',
        'ACTIVE' => 'Active filters',
        'REMOVE' => 'Remove filter {name}',
        'UNREAD' => '{count} unread conversations',
        'STATUS' => 'Status',
        'CHANNEL' => 'Channel',
        'ALL_CHANNELS' => 'All channels',
        'SHOW_ALL_CHANNELS' => 'Show all channels',
        'COLLAPSE_CHANNELS' => 'Collapse channel list',
        'LABEL' => 'Label',
        'SORT' => 'Sort',
        'ADVANCED' => 'Advanced filters',
        'CLEAR' => 'Clear filters',
        'STATUS_ITEMS' => [
            'open' => 'Open',
            'pending' => 'Pending',
            'snoozed' => 'Snoozed',
            'resolved' => 'Resolved',
            'all' => 'All',
        ],
        'SORT_ITEMS' => [
            'last_activity_at_desc' => 'Newest',
            'waiting_since_asc' => 'Waiting longest',
            'unread' => 'Most unread',
        ],
    ],
    'ASSIGNEE_TYPE_TABS' => [
        'me' => 'Mine',
        'unassigned' => 'Unassigned',
        'all' => 'All',
    ],
    'CHAT_STATUS_FILTER_ITEMS' => [
        'open' => [
            'TEXT' => 'Open',
        ],
        'resolved' => [
            'TEXT' => 'Resolved',
        ],
        'pending' => [
            'TEXT' => 'Pending',
        ],
        'snoozed' => [
            'TEXT' => 'Snoozed',
        ],
        'all' => [
            'TEXT' => 'All',
        ],
    ],
    'VIEW_FILTER' => 'View',
    'CHAT_TIME_STAMP' => [
        'CREATED' => [
            'LATEST' => 'Created',
            'OLDEST' => 'Created at:',
        ],
        'LAST_ACTIVITY' => [
            'NOT_ACTIVE' => 'Last activity:',
            'ACTIVE' => 'Last activity',
        ],
    ],
    'SORT_ORDER_ITEMS' => [
        'last_activity_at_asc' => [
            'TEXT' => 'Last activity: Oldest first',
        ],
        'last_activity_at_desc' => [
            'TEXT' => 'Last activity: Newest first',
        ],
        'created_at_desc' => [
            'TEXT' => 'Created at: Newest first',
        ],
        'created_at_asc' => [
            'TEXT' => 'Created at: Oldest first',
        ],
        'priority_desc' => [
            'TEXT' => 'Priority: Highest first',
        ],
        'priority_asc' => [
            'TEXT' => 'Priority: Lowest first',
        ],
        'waiting_since_asc' => [
            'TEXT' => 'Pending Response: Longest first',
        ],
        'waiting_since_desc' => [
            'TEXT' => 'Pending Response: Shortest first',
        ],
        'priority_desc_created_at_asc' => [
            'TEXT' => 'Priority: Highest first, Created: Oldest first',
        ],
        'unread' => [
            'TEXT' => 'Unread Count: Highest first',
        ],
    ],
    'ATTACHMENTS' => [
        'image' => [
            'CONTENT' => 'Picture message',
        ],
        'audio' => [
            'CONTENT' => 'Audio message',
        ],
        'video' => [
            'CONTENT' => 'Video message',
        ],
        'file' => [
            'CONTENT' => 'File Attachment',
        ],
        'location' => [
            'CONTENT' => 'Location',
        ],
        'ig_reel' => [
            'CONTENT' => 'Instagram Reel',
        ],
        'fallback' => [
            'CONTENT' => 'has shared a url',
        ],
        'contact' => [
            'CONTENT' => 'Shared contact card',
        ],
        'embed' => [
            'CONTENT' => 'Embedded content',
        ],
        'sticker' => [
            'CONTENT' => 'Sticker',
        ],
    ],
    'CHAT_SORT_BY_FILTER' => [
        'TITLE' => 'Sort conversation',
        'DROPDOWN_TITLE' => 'Sort by',
        'ITEMS' => [
            'LATEST' => [
                'NAME' => 'Last activity at',
                'LABEL' => 'Last activity',
            ],
            'CREATED_AT' => [
                'NAME' => 'Created at',
                'LABEL' => 'Created at',
            ],
            'LAST_USER_MESSAGE_AT' => [
                'NAME' => 'Last user message at',
                'LABEL' => 'Last message',
            ],
        ],
    ],
    'RECEIVED_VIA_EMAIL' => 'Received via email',
    'VIEW_TWEET_IN_TWITTER' => 'View tweet in Twitter',
    'REPLY_TO_TWEET' => 'Reply to this tweet',
    'LINK_TO_STORY' => 'Go to instagram story',
    'SENT' => 'Sent successfully',
    'READ' => 'Read successfully',
    'DELIVERED' => 'Delivered successfully',
    'DRAFT_LABEL' => 'Draft',
    'NO_MESSAGES' => 'No Messages',
    'SENDER_YOU' => 'You',
    'NO_CONTENT' => 'No content available',
    // Mở rộng của Yona: nhãn thẻ hội thoại cho năng lực `friend_request`.
    'FRIEND_REQUEST' => '[Friend request]',
    'HIDE_QUOTED_TEXT' => 'Hide Quoted Text',
    'SHOW_QUOTED_TEXT' => 'Show Quoted Text',
    'MESSAGE_READ' => 'Read',
    'SENDING' => 'Sending',
    'UNREAD_COUNT_OVERFLOW' => '9+',
    'AWAITING_REPLY' => [
        'TITLE_ONE' => '{name} awaits your reply',
        'TITLE_MANY' => '{count} people await your reply',
        'SINCE_ONE' => 'unanswered for {time}',
        'SINCE_MANY' => 'longest {time} · {names}',
        'OPEN' => 'See who is waiting for your reply',
        'HEADING' => 'Waiting for your reply',
        'HINT' => 'Their message is the last one and has gone unanswered for over an hour. Automated mail and a plain ok or thanks do not count. Reply and it leaves this list.',
        'DISMISS' => 'No reply needed',
        'DISMISS_ALL' => 'Clear all',
        'DISMISS_ERROR' => 'Could not remove the conversation from the waiting list. Please try again.',
        'ALL_DONE' => 'Nobody is waiting on you any more. Nice and tidy!',
    ],
    'AWAITING_THEIR_REPLY' => [
        'STRIP_ONE' => 'Waiting on {name}',
        'STRIP_MANY' => 'Waiting on {count} people',
        'OPEN' => 'Show the people you are waiting on',
        'HEADING' => 'Waiting on them',
        'HINT' => 'Questions or requests you sent that have gone unanswered for over 4 hours. They leave the list once answered.',
        'EMPTY' => 'Nobody left to wait on. Every question got an answer.',
        'ASK_AGAIN' => 'Ask again',
        'ASK_AGAIN_TEXT' => 'Did you get a chance to look at my message above?',
        'DISMISS' => 'Stop waiting',
        'DISMISS_ALL' => 'Clear all',
        'DISMISS_ERROR' => 'Could not remove the conversation from the waiting list. Please try again.',
    ],
    'FOCUSED_LIST_BACK' => 'Back to all conversations',
    'REMINDERS' => [
        'MENU_ITEM' => 'Remind me later…',
        'CHANGE' => 'Change reminder…',
        'CANCEL' => 'Cancel reminder',
        'DIALOG_TITLE' => 'Remind me later',
        'DIALOG_DESCRIPTION' => 'Your conversation with {name} leaves the inbox for now. At the chosen time it comes back to the top with a notification; a new message from them brings it back sooner.',
        'CURRENT' => 'Reminder set for {time}',
        'PRESETS' => [
            'IN_AN_HOUR' => 'In 1 hour',
            'IN_THREE_HOURS' => 'In 3 hours',
            'THIS_EVENING' => 'This evening',
            'THIS_MORNING' => 'This morning',
            'TOMORROW' => 'Tomorrow morning',
            'WEEKEND' => 'This weekend',
            'NEXT_WEEK' => 'Next week',
        ],
        'CUSTOM' => 'Pick a date and time',
        'CUSTOM_SUBMIT' => 'Set',
        'CUSTOM_PAST' => 'Pick a time in the future.',
        'SCHEDULED' => 'You will be reminded {time}',
        'CANCELLED' => 'Reminder cancelled, the conversation is back in your inbox',
        'TODAY_AT' => 'today {time}',
        'TOMORROW_AT' => 'tomorrow {time}',
        'REMIND_AT' => 'Remind {time}',
        'STRIP_ONE' => 'Reminder for {name}',
        'STRIP_MANY' => '{count} conversations with reminders',
        'STRIP_EARLIEST' => 'next {time}',
        'OPEN' => 'See conversations with reminders',
        'HEADING' => 'Reminders',
        'HINT' => 'Each conversation comes back to the top of your inbox at its time. Use ⋯ on a card to change or cancel.',
        'EMPTY' => 'No conversations have reminders.',
    ],
];
