<?php
// Place event-fighter-db.php one level ABOVE the site's document root.
return [
    'dsn' => 'mysql:host=localhost;dbname=DATABASE;charset=utf8mb4',
    'user' => 'DATABASE_USER',
    'password' => '',
    'origins' => [
        'https://event-fighter.online',
        'https://www.event-fighter.online',
        'https://sergey-develop.github.io',
    ],
];
