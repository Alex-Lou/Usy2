// Before the first paint (index.html, #neon-boot): MemoChat's loader in its own colours and name.
// A file rather than inline: the site's security policy only runs scripts it serves itself.
if (location.pathname.startsWith("/messages")) document.documentElement.dataset.boot = "chat";
