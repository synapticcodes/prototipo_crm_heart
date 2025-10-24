Evolution API v2 – API Reference (RAG ready)

This document contains a cleaned and consolidated reference for the Evolution API v2.
The content has been curated for retrieval augmented generation (RAG).
All metadata, styling, examples and marketing copy have been removed.
Only the practical information required to understand and call each endpoint is kept.
Each section is organized by API category and lists every endpoint with its method, path, purpose, key parameters, request body and response schema.
Unless otherwise noted, all endpoints require an apikey header containing your authorization token.

⸻

## Início

### Get Information
	•	Method & Path: GET /
	•	Purpose: Returns general metadata about the Evolution API service. Useful for confirming that the API is operational.
	•	Response: JSON object with the following fields:
	•	status (integer) – HTTP‑like status code (200 when successful).
	•	message (string) – human‑friendly status message, e.g. “Welcome to the Evolution API, it is working!”.
	•	version (string) – current API version, e.g. "1.7.4".
	•	swagger (string) – URL to the Swagger/OpenAPI documentation.
	•	manager (string) – URL to the API manager dashboard.
	•	documentation (string) – URL to the full documentation.

⸻

## Instances

Endpoints for creating, managing and connecting WhatsApp instances.

### Create Instance
	•	Method & Path: POST /instance/create
	•	Purpose: Creates a new WhatsApp integration instance.
	•	Headers: Content-Type: application/json, apikey.
	•	Request Body (JSON): Must include at least instanceName (string) and token (string). Optional fields:
	•	qrcode (boolean) – whether to generate a QR code immediately.
	•	number (string) – owner’s phone number (country code included).
	•	integration (string) – integration type, e.g. WHATSAPP-BAILEYS.
	•	rejectCall (boolean) – auto‑reject incoming calls.
	•	msgCall (string) – message to send when rejecting calls.
	•	groupsIgnore (boolean) – ignore group notifications.
	•	alwaysOnline (boolean) – keep the session always online.
	•	readMessages / readStatus / syncFullHistory (booleans) – behaviour flags.
	•	proxyHost, proxyPort, proxyProtocol, proxyUsername, proxyPassword – proxy configuration.
	•	webhook – nested object with fields url (string), byEvents (boolean), base64 (boolean), optional custom headers (object), and events (array of strings).
	•	rabbitmq, sqs – nested objects with enabled (boolean) and events (array of strings).
	•	chatwootAccountId (number), chatwootToken (string), chatwootUrl (string), plus flags controlling Chatwoot integration (e.g. chatwootSignMsg, chatwootReopenConversation, etc.).
	•	Responses:
	•	201 Created – returns an object with instance (details such as instanceName, instanceId and status), hash.apikey (string) and settings (reflecting chosen options).
	•	403 Forbidden – returned when the request cannot be processed due to invalid credentials or plan limits ￼.

### Fetch Instances
	•	Method & Path: GET /instance/fetchInstances
	•	Purpose: Retrieves all instances associated with the authenticated user. Supports optional filters.
	•	Query Parameters:
	•	instanceName (string, optional) – filter by instance name.
	•	instanceId (string, optional) – filter by instance ID.
	•	Response: JSON array of objects; each object contains an instance object with fields such as instanceName, instanceId, owner, profileName, profilePictureUrl, profileStatus, status (e.g. open or close), serverUrl, apikey, and nested integration information (e.g. integration and webhook_wa_business) ￼.

### Instance Connect
	•	Method & Path: GET /instance/connect/{instance}
	•	Path Parameters:
	•	instance (string, required) – name or ID of the instance to connect ￼.
	•	Query Parameters:
	•	number (string, optional) – phone number (including country code) to connect ￼.
	•	Purpose: Generates a pairing code and QR code for linking a WhatsApp device. Used to start or re‑connect a session.
	•	Response: 200 – returns an object containing pairingCode (string), code (string – long pairing code), and count (integer – number of times the code was requested) ￼.
	•	404 – returned if the instance does not exist or cannot be connected.

### Restart Instance
	•	Method & Path: PUT /instance/restart/{instance}
	•	Path Parameters: instance (string, required) – ID or name of the instance to restart.
	•	Purpose: Restarts the session of an existing instance. Useful if the session is stuck or disconnected.
	•	Request Body: empty.
	•	Response: 200 with message confirming the restart; 404 if the instance does not exist.

### Connection State
	•	Method & Path: GET /instance/connectionState/{instance}
	•	Path Parameters: instance (string, required).
	•	Purpose: Returns the current connection status of the instance (e.g. open, close, pairing, connecting).
	•	Response: 200 – returns an object with status fields; 404 if instance not found.

### Logout Instance
	•	Method & Path: DELETE /instance/logout/{instance}
	•	Path Parameters: instance (string, required).
	•	Purpose: Logs out the WhatsApp session for the specified instance and invalidates the pairing.
	•	Response: 200 with a confirmation message; 404 if the instance does not exist.

### Delete Instance
	•	Method & Path: DELETE /instance/delete/{instance}
	•	Path Parameters: instance (string, required).
	•	Purpose: Permanently removes an instance and all associated data.
	•	Response: 200 when the instance is deleted; 404 if the instance does not exist.

### Set Presence
	•	Method & Path: POST /instance/setPresence/{instance}
	•	Path Parameters: instance (string, required).
	•	Purpose: Sets the WhatsApp online status for an instance (e.g. online, offline, typing).
	•	Request Body: JSON object with a presence field specifying the desired status.
	•	Response: 200 if updated; 404 if the instance does not exist.

⸻

## Webhook

Webhooks allow the API to push real‑time events to your server.

### Set Webhook
	•	Method & Path: POST /instance/webhook/set
	•	Purpose: Configures or updates the webhook settings for an instance.
	•	Request Body (JSON):
	•	instance (string) – instance ID/name.
	•	url (string) – callback URL to receive events.
	•	events (array of strings) – list of events to subscribe (e.g. MESSAGE_RECEIVED, MESSAGE_SENT, CHAT_UPDATED).
	•	base64 (boolean) – whether to include media content as base64.
	•	byEvents (boolean) – whether to group events.
	•	Response: 200 on success. Returns the saved webhook configuration.

### Find Webhook
	•	Method & Path: GET /instance/webhook/find
	•	Query Parameters: instance (string, required) – the instance ID/name.
	•	Purpose: Retrieves the current webhook configuration for an instance.
	•	Response: returns the webhook settings or 404 if none configured.

⸻

## Settings

Endpoints for managing instance settings.

### Set Settings
	•	Method & Path: POST /instance/settings/set
	•	Purpose: Updates settings of a given instance.
	•	Request Body: JSON object with fields such as rejectCall (boolean), msgCall (string), groupsIgnore (boolean), alwaysOnline, readMessages, readStatus, syncFullHistory. Each field corresponds to a setting described in Create Instance.
	•	Response: returns the updated settings for the instance.

### Find Settings
	•	Method & Path: GET /instance/settings/find
	•	Query Parameters: instance (string, required).
	•	Purpose: Retrieves the current settings for an instance.
	•	Response: returns the settings object or 404 if not found.

⸻

## Send Message

Endpoints for sending different types of messages through a WhatsApp instance.

### Send Plain Text
	•	Method & Path: POST /message/sendText/{instance}
	•	Path Parameters: instance (string, required) – ID of the instance.
	•	Purpose: Sends a text message to a contact or group.
	•	Request Body (JSON):
	•	to (string, required) – recipient’s WhatsApp ID (in the format <number>@s.whatsapp.net or group ID).
	•	text (string, required) – message content.
	•	delay (number, optional) – delay in milliseconds before sending.
	•	schedule (datetime string, optional) – schedule message for future send.
	•	Response: Returns a message identifier and status when queued.

### Send Status
	•	Method & Path: POST /message/sendStatus/{instance}
	•	Purpose: Sends a temporary status (story) update to a WhatsApp account.
	•	Request Body: JSON with image, video or text fields depending on the type of status.
	•	Response: confirmation of status posting.

### Send Media
	•	Method & Path: POST /message/sendMedia/{instance}
	•	Purpose: Sends an image, video or document.
	•	Request Body: JSON fields include:
	•	to (string, required).
	•	fileUrl (string, required) – URL of the media file.
	•	fileName (string, optional) – custom filename.
	•	caption (string, optional).
	•	mimetype (string, optional).
	•	Response: returns message ID and status.

### Send WhatsApp Audio
	•	Method & Path: POST /message/sendAudio/{instance}
	•	Purpose: Sends an audio file (voice note) to a contact or group.
	•	Request Body: fields similar to Send Media, but the mimetype should be an audio MIME type (audio/ogg; codecs=opus etc.).
	•	Response: message ID and status.

### Send Sticker
	•	Method & Path: POST /message/sendSticker/{instance}
	•	Purpose: Sends a sticker file.
	•	Request Body:
	•	to (string, required).
	•	fileUrl (string, required) – URL of the sticker image (webp).
	•	Response: message ID and status.

### Send Location
	•	Method & Path: POST /message/sendLocation/{instance}
	•	Purpose: Sends a location message.
	•	Request Body:
	•	to (string, required).
	•	latitude (number) and longitude (number) – coordinates.
	•	description (string, optional) – description of the location.
	•	Response: confirmation with message ID.

### Send Contact
	•	Method & Path: POST /message/sendContact/{instance}
	•	Purpose: Sends one or more contacts.
	•	Request Body: JSON with to (string) and contacts (array of contact objects). Each contact may include name, phone, org, email.
	•	Response: message ID and status.

### Send Reaction
	•	Method & Path: POST /message/sendReaction/{instance}
	•	Purpose: Sends a reaction (emoji) to an existing message.
	•	Request Body:
	•	to (string, required) – the message ID (not the contact).
	•	reaction (string, required) – emoji to react with.
	•	Response: acknowledgment with reaction status.

### Send Poll
	•	Method & Path: POST /message/sendPoll/{instance}
	•	Purpose: Creates and sends a poll to a chat.
	•	Request Body:
	•	to (string, required).
	•	question (string, required).
	•	options (array of strings, required) – possible answers.
	•	allowsMultipleAnswers (boolean, optional).
	•	Response: poll message ID and status.

### Send List
	•	Method & Path: POST /message/sendList/{instance}
	•	Purpose: Sends a list message with multiple selectable items.
	•	Request Body: complex JSON containing to (string), title (string), sections (array of sections, each with title and rows), and optional buttonText.
	•	Response: message ID and status.

### Send Buttons
	•	Method & Path: POST /message/sendButtons/{instance}
	•	Purpose: Sends a message with up to 3 buttons that the recipient can tap.
	•	Request Body: JSON with to, text, and buttons (array of objects with displayText and id).
	•	Response: message ID and status.

⸻

## Chat Controller

Endpoints for managing chats, messages and presence.

### Check is WhatsApp
	•	Method & Path: POST /chat/checkIsWhatsApp/{instance}
	•	Purpose: Verifies if a phone number is registered on WhatsApp.
	•	Request Body: JSON with number (string).
	•	Response: object with exists (boolean) and possibly name.

### Mark Message As Read / Unread
	•	Methods & Paths:
	•	POST /chat/markAsRead/{instance}
	•	POST /chat/markAsUnread/{instance}
	•	Purpose: Marks a chat’s messages as read or unread.
	•	Request Body: chatId (string) or messageId (string) depending on the call.
	•	Response: status confirmation.

### Archive Chat
	•	Method & Path: POST /chat/archive/{instance}
	•	Purpose: Archives a chat.
	•	Request Body: chatId (string).
	•	Response: confirmation.

### Delete Message for Everyone
	•	Method & Path: DELETE /chat/deleteMessageForEveryone/{instance}
	•	Purpose: Deletes a message for all participants.
	•	Request Body: messageId (string).
	•	Response: confirmation.

### Update Message
	•	Method & Path: POST /chat/updateMessage/{instance}
	•	Purpose: Edits a previously sent message (text only).
	•	Request Body: messageId (string) and text (string).
	•	Response: status of update.

### Send Presence
	•	Method & Path: POST /chat/sendPresence/{instance}
	•	Purpose: Sends a presence update to indicate typing, recording, paused or available.
	•	Request Body: to (string) and presence (string).
	•	Response: confirmation.

### Update Block Status
	•	Method & Path: POST /chat/updateBlockStatus/{instance}
	•	Purpose: Blocks or unblocks a contact.
	•	Request Body: number (string) and block (boolean).
	•	Response: block status.

### Fetch Profile Picture URL
	•	Method & Path: POST /chat/fetchProfilePictureURL/{instance}
	•	Purpose: Retrieves the profile picture URL of a contact or group.
	•	Request Body: id (string – contact or group ID).
	•	Response: object with url field containing the picture URL.

### Get Base64 From Media Message
	•	Method & Path: POST /chat/getBase64FromMediaMessage/{instance}
	•	Purpose: Downloads a previously sent/received media message and returns it as base64.
	•	Request Body: messageId (string).
	•	Response: base64 string.

### Find Contacts
	•	Method & Path: POST /chat/findContacts/{instance}
	•	Purpose: Returns contact information (name, status) for numbers.
	•	Request Body: numbers (array of strings).
	•	Response: array of contact objects.

### Find Messages
	•	Method & Path: POST /chat/findMessages/{instance}
	•	Purpose: Searches messages in a chat.
	•	Request Body:
	•	chatId (string) – ID of the chat.
	•	query (string) – search term.
	•	limit (number, optional) – maximum number of results.
	•	Response: array of messages containing message IDs and content.

### Find Status Message
	•	Method & Path: POST /chat/findStatusMessage/{instance}
	•	Purpose: Retrieves the status (story) posted by a contact.
	•	Request Body: to (string).
	•	Response: status messages with timestamps and media.

### Find Chats
	•	Method & Path: POST /chat/findChats/{instance}
	•	Purpose: Lists chats that match a search term.
	•	Request Body: query (string).
	•	Response: array of chat IDs and names.

⸻

## Profile Settings

### Fetch Business Profile
	•	Method & Path: POST /profile/fetchBusinessProfile/{instance}
	•	Purpose: Retrieves the business profile (WhatsApp Business settings) of an instance.
	•	Request Body: none.
	•	Response: JSON with fields like about, address, email, website, description, etc.

### Fetch Profile
	•	Method & Path: POST /profile/fetch/{instance}
	•	Purpose: Retrieves the current profile information (name and status) for the instance.
	•	Response: object with name and status.

### Update Profile Name
	•	Method & Path: POST /profile/updateName/{instance}
	•	Request Body: name (string).
	•	Purpose: Updates the instance’s display name.
	•	Response: confirmation.

### Update Profile Status
	•	Method & Path: POST /profile/updateStatus/{instance}
	•	Request Body: status (string).
	•	Purpose: Updates the profile’s status message.
	•	Response: confirmation.

### Update Profile Picture
	•	Method & Path: POST /profile/updatePicture/{instance}
	•	Purpose: Changes the profile picture.
	•	Request Body:
	•	fileUrl (string) – URL to the new picture.
	•	Response: confirmation.

### Remove Profile Picture
	•	Method & Path: DELETE /profile/removePicture/{instance}
	•	Purpose: Removes the profile picture.
	•	Response: confirmation.

### Fetch Privacy Settings
	•	Method & Path: GET /profile/privacySettings/{instance}
	•	Purpose: Returns the privacy settings (e.g. last‑seen, profile picture visibility, read receipts).
	•	Response: settings object.

### Update Privacy Settings
	•	Method & Path: POST /profile/updatePrivacySettings/{instance}
	•	Purpose: Updates privacy settings.
	•	Request Body: object with boolean fields like lastSeen, profilePhoto, about, status, readReceipts controlling who can see each item.
	•	Response: updated settings.

⸻

## Group Controller

Endpoints for managing WhatsApp groups.

### Create Group
	•	Method & Path: POST /group/create/{instance}
	•	Purpose: Creates a new group.
	•	Request Body:
	•	subject (string, required) – group name.
	•	participants (array of strings, required) – list of numbers to add.
	•	Response: group ID and status.

### Update Group Picture
	•	Method & Path: POST /group/updatePicture/{instance}
	•	Purpose: Updates the group profile picture.
	•	Request Body: groupId (string) and fileUrl (string).
	•	Response: confirmation.

### Update Group Subject
	•	Method & Path: POST /group/updateSubject/{instance}
	•	Purpose: Changes the group’s name.
	•	Request Body: groupId (string) and subject (string).
	•	Response: confirmation.

### Update Group Description
	•	Method & Path: POST /group/updateDescription/{instance}
	•	Purpose: Sets the group description.
	•	Request Body: groupId and description.
	•	Response: confirmation.

### Fetch Invite Code
	•	Method & Path: GET /group/fetchInviteCode/{instance}
	•	Purpose: Retrieves the group invite code.
	•	Query Parameters: groupId (string).
	•	Response: invite code string.

### Revoke Invite Code
	•	Method & Path: POST /group/revokeInviteCode/{instance}
	•	Purpose: Invalidates and regenerates the group invite code.
	•	Request Body: groupId (string).
	•	Response: new invite code.

### Send Group Invite
	•	Method & Path: POST /group/sendInvite/{instance}
	•	Purpose: Sends a group invite link to a user.
	•	Request Body: groupId and to (string – recipient’s WhatsApp ID).
	•	Response: confirmation.

### Find Group by Invite Code
	•	Method & Path: GET /group/findByInviteCode/{instance}
	•	Purpose: Finds a group using an invite code.
	•	Query Parameters: code (string).
	•	Response: group information.

### Find Group by JID
	•	Method & Path: GET /group/findByJid/{instance}
	•	Purpose: Retrieves group details by JID (WhatsApp group ID).
	•	Query Parameters: jid (string).
	•	Response: group information.

### Fetch All Groups
	•	Method & Path: GET /group/fetchAll/{instance}
	•	Purpose: Lists all groups the instance is a participant of.
	•	Response: array of groups with IDs and names.

### Find Group Members
	•	Method & Path: GET /group/findMembers/{instance}
	•	Purpose: Returns the participants of a group.
	•	Query Parameters: groupId (string).
	•	Response: list of participants with numbers and names.

### Update Group Members
	•	Method & Path: POST /group/updateMembers/{instance}
	•	Purpose: Adds or removes participants.
	•	Request Body: groupId and participantsToAdd / participantsToRemove (arrays of strings).
	•	Response: updated participants list.

### Update Group Setting
	•	Method & Path: POST /group/updateSetting/{instance}
	•	Purpose: Toggles admin‑only mode for editing group info or sending messages.
	•	Request Body: groupId and setting (string, e.g. announcement or restrict).
	•	Response: confirmation.

### Toggle Ephemeral
	•	Method & Path: POST /group/toggleEphemeral/{instance}
	•	Purpose: Enables or disables disappearing messages for the group.
	•	Request Body: groupId and ephemeralDuration (integer – duration in seconds; 0 to disable).
	•	Response: confirmation.

### Leave Group
	•	Method & Path: DELETE /group/leave/{instance}
	•	Purpose: Leaves a group.
	•	Query Parameters: groupId (string).
	•	Response: confirmation.

⸻

## Typebot

Typebot endpoints manage conversational bots built with the Typebot platform.

### Create Typebot
	•	Method & Path: POST /typebot/create/{instance}
	•	Purpose: Creates a new Typebot integration.
	•	Request Body: JSON with name (string), typebotId (string) and other configuration.
	•	Response: details of the created bot.

### Start Typebot
	•	Method & Path: POST /typebot/start/{instance}
	•	Purpose: Starts (activates) a Typebot session for the instance.
	•	Request Body: typebotId (string).
	•	Response: confirmation.

### Find Typebot
	•	Method & Path: GET /typebot/find/{instance}
	•	Purpose: Retrieves information about a specific Typebot integration.
	•	Query Parameters: typebotId (string).
	•	Response: bot details.

### Fetch Typebot
	•	Method & Path: GET /typebot/fetch/{instance}
	•	Purpose: Lists all Typebot integrations linked to an instance.
	•	Response: array of bots.

### Update Typebot
	•	Method & Path: POST /typebot/update/{instance}
	•	Purpose: Updates configuration of a Typebot.
	•	Request Body: typebotId and fields to update.
	•	Response: updated bot configuration.

### Delete Typebot
	•	Method & Path: DELETE /typebot/delete/{instance}
	•	Purpose: Removes a Typebot integration.
	•	Query Parameters: typebotId (string).
	•	Response: confirmation.

### Change Session Status
	•	Method & Path: POST /typebot/changeSessionStatus/{instance}
	•	Purpose: Changes the status of a Typebot session (e.g. start or pause).
	•	Request Body: typebotId and status (string).
	•	Response: confirmation.

### Fetch Session Typebot
	•	Method & Path: GET /typebot/fetchSession/{instance}
	•	Purpose: Retrieves the current session status of a Typebot integration.
	•	Query Parameters: typebotId (string).
	•	Response: session details.

### Settings Typebot
	•	Method & Path: POST /typebot/settings/{instance}
	•	Purpose: Updates Typebot settings.
	•	Request Body: typebotId and configuration fields.
	•	Response: updated settings.

### Fetch Typebot Settings
	•	Method & Path: GET /typebot/fetchSettings/{instance}
	•	Purpose: Retrieves the current settings for a Typebot.
	•	Query Parameters: typebotId (string).
	•	Response: settings object.

⸻

## OpenAI (Bots)

Endpoints for managing OpenAI chat‑bots integrated with Evolution API.
These bots allow you to route messages to OpenAI’s models (e.g. GPT‑3.5) and return responses.

### Create OpenAI Bot
	•	Method & Path: POST /openai/create/{instance}
	•	Purpose: Creates a new OpenAI bot.
	•	Request Body: fields include botName (string), model (string – e.g. gpt-3.5-turbo), apiKey (string – OpenAI key), systemPrompt (string) and optional behaviour settings (temperature, maxTokens, etc.).
	•	Response: details of the created bot including bot ID.

### Find OpenAI Bot
	•	Method & Path: GET /openai/find/{instance}
	•	Purpose: Retrieves a single bot by ID.
	•	Query Parameters: botId (string).
	•	Response: bot configuration.

### Find OpenAI Bots
	•	Method & Path: GET /openai/findAll/{instance}
	•	Purpose: Lists all OpenAI bots associated with an instance.
	•	Response: array of bots.

### Update OpenAI Bot
	•	Method & Path: PUT /openai/update/{instance}
	•	Purpose: Updates an existing bot.
	•	Request Body: botId and updated fields (model, systemPrompt, etc.).
	•	Response: updated bot details.

### Delete OpenAI Bot
	•	Method & Path: DELETE /openai/delete/{instance}
	•	Purpose: Removes an OpenAI bot.
	•	Query Parameters: botId (string).
	•	Response: confirmation.

### Find OpenAI Creds
	•	Method & Path: GET /openai/creds/{instance}
	•	Purpose: Retrieves the OpenAI API credentials associated with the instance.
	•	Response: keys and configuration for the bot.

### Creds Config OpenAI
	•	Method & Path: POST /openai/credsConfig/{instance}
	•	Purpose: Sets or updates the OpenAI credentials.
	•	Request Body: apiKey (string) and other configuration.
	•	Response: confirmation.

### Settings Config OpenAI
	•	Method & Path: POST /openai/settingsConfig/{instance}
	•	Purpose: Sets default settings for OpenAI conversations (e.g. temperature, max tokens, language).
	•	Request Body: configuration fields.
	•	Response: updated settings.

### Find Settings OpenAI
	•	Method & Path: GET /openai/createSettings/{instance}
	•	Purpose: Retrieves the stored settings for OpenAI integration.
	•	Response: settings object.

### Change Status OpenAI
	•	Method & Path: POST /openai/changeStatus/{instance}
	•	Purpose: Enables or disables the OpenAI bot.
	•	Request Body: botId and status (boolean or string).
	•	Response: confirmation.

### Find Sessions OpenAI
	•	Method & Path: GET /openai/sessions/{instance}
	•	Purpose: Lists recent conversations managed by the OpenAI bot.
	•	Response: array of session objects with IDs and timestamps.

⸻

## Evolution Bot

Endpoints for managing in‑house AI bots (Evolution Bot). These bots run on the Evolution infrastructure rather than OpenAI.

### Create Evolution Bot
	•	Method & Path: POST /evolutionBot/create/{instance}
	•	Purpose: Creates a new Evolution Bot.
	•	Request Body: botName (string), prompt (string), and configuration parameters.
	•	Response: new bot details.

### Find Evolution Bots
	•	Method & Path: GET /evolutionBot/findAll/{instance}
	•	Purpose: Lists all Evolution Bots for an instance.
	•	Response: array of bots.

### Fetch Evolution Bot
	•	Method & Path: GET /evolutionBot/fetch/{instance}
	•	Purpose: Retrieves a bot by ID.
	•	Query Parameters: botId.
	•	Response: bot details.

### Update Evolution Bot
	•	Method & Path: PUT /evolutionBot/update/{instance}
	•	Purpose: Updates a bot’s configuration.
	•	Request Body: botId and new values.
	•	Response: updated bot info.

### Delete Evolution Bot
	•	Method & Path: DELETE /evolutionBot/delete/{instance}
	•	Purpose: Removes a bot.
	•	Query Parameters: botId.
	•	Response: confirmation.

### Set Settings Bot
	•	Method & Path: POST /evolutionBot/setSettings/{instance}
	•	Purpose: Applies settings to an Evolution Bot (e.g. default response behaviour).
	•	Request Body: botId and settings fields.
	•	Response: updated settings.

### Find Settings Bot
	•	Method & Path: GET /evolutionBot/findSettings/{instance}
	•	Purpose: Retrieves the settings for a bot.
	•	Query Parameters: botId.
	•	Response: settings.

### Change Evolution Bot Status
	•	Method & Path: POST /evolutionBot/changeStatus/{instance}
	•	Purpose: Enables or disables a bot.
	•	Request Body: botId and status.
	•	Response: confirmation.

### Fetch Evolution Bot Session
	•	Method & Path: GET /evolutionBot/fetchSession/{instance}
	•	Purpose: Retrieves current sessions (conversations) for an Evolution Bot.
	•	Query Parameters: botId.
	•	Response: list of sessions.

⸻

## Dify

Endpoints for managing bots built using the Dify AI platform.

### Create Dify Bot
	•	Method & Path: POST /dify/create/{instance}
	•	Purpose: Creates a new Dify bot integration.
	•	Request Body: botName (string) and integration configuration.
	•	Response: new bot details.

### Find Dify Bots
	•	Method & Path: GET /dify/findAll/{instance}
	•	Purpose: Lists all Dify bots for an instance.
	•	Response: array of bots.

### Find Dify Bot
	•	Method & Path: GET /dify/find/{instance}
	•	Purpose: Retrieves details about a specific Dify bot.
	•	Query Parameters: botId.
	•	Response: bot details.

### Update Dify Bot
	•	Method & Path: PUT /dify/update/{instance}
	•	Purpose: Updates a Dify bot.
	•	Request Body: botId and configuration fields.
	•	Response: updated bot info.

### Set Dify Settings
	•	Method & Path: POST /dify/setSettings/{instance}
	•	Purpose: Updates the settings for a Dify bot.
	•	Request Body: botId and settings.
	•	Response: updated settings.

### Find Dify Settings
	•	Method & Path: GET /dify/findSettings/{instance}
	•	Purpose: Retrieves settings for a Dify bot.
	•	Query Parameters: botId.
	•	Response: settings.

### Change Status Bot
	•	Method & Path: POST /dify/changeStatus/{instance}
	•	Purpose: Enables or disables a Dify bot.
	•	Request Body: botId and status.
	•	Response: confirmation.

### Find Status Bot
	•	Method & Path: GET /dify/findStatus/{instance}
	•	Purpose: Retrieves the current status (enabled/disabled) of a bot.
	•	Query Parameters: botId.
	•	Response: status object.

⸻

## Flowise

Flowise endpoints manage bots built using the Flowise automation platform.

### Create Flowise Bot
	•	Method & Path: POST /flowise/create/{instance}
	•	Purpose: Creates a Flowise bot integration.
	•	Request Body: botName, workflowId and other configuration.
	•	Response: new bot details.

### Find Flowise Bots
	•	Method & Path: GET /flowise/findAll/{instance}
	•	Purpose: Lists all Flowise bots.
	•	Response: array of bots.

### Find Flowise Bot
	•	Method & Path: GET /flowise/find/{instance}
	•	Purpose: Retrieves a single Flowise bot by ID.
	•	Query Parameters: botId.
	•	Response: bot details.

### Update Flowise Bot
	•	Method & Path: POST /flowise/update/{instance}
	•	Purpose: Updates the configuration of a Flowise bot.
	•	Request Body: botId and fields to update.
	•	Response: updated bot configuration.

### Delete Flowise Bot
	•	Method & Path: DELETE /flowise/delete/{instance}
	•	Purpose: Deletes a Flowise bot.
	•	Query Parameters: botId.
	•	Response: confirmation.

### Set Settings Flowise Bots
	•	Method & Path: POST /flowise/setSettings/{instance}
	•	Purpose: Updates settings for a Flowise bot.
	•	Request Body: botId and settings.
	•	Response: updated settings.

### Find Flowise Settings
	•	Method & Path: GET /flowise/findSettings/{instance}
	•	Purpose: Retrieves settings for a Flowise bot.
	•	Query Parameters: botId.
	•	Response: settings.

### Change Status Session
	•	Method & Path: POST /flowise/changeStatus/{instance}
	•	Purpose: Enables or disables the Flowise bot session.
	•	Request Body: botId and status.
	•	Response: confirmation.

### Find Sessions Flowise
	•	Method & Path: GET /flowise/findSessions/{instance}
	•	Purpose: Lists the sessions (conversations) for a Flowise bot.
	•	Query Parameters: botId.
	•	Response: array of session records.

⸻

## Chatwoot

Endpoints for integrating with Chatwoot (customer support platform).

### Set Chatwoot
	•	Method & Path: POST /chatwoot/set/{instance}
	•	Purpose: Configures Chatwoot integration for an instance.
	•	Request Body: accountId (string), token (string), url (string) and other Chatwoot settings.
	•	Response: saved configuration.

### Find Chatwoot
	•	Method & Path: GET /chatwoot/find/{instance}
	•	Purpose: Retrieves the Chatwoot configuration.
	•	Query Parameters: instance (string).
	•	Response: Chatwoot settings or 404 if not configured.

⸻

## Websocket

Endpoints to configure real‑time WebSocket notifications.

### Set Websocket
	•	Method & Path: POST /websocket/set/{instance}
	•	Purpose: Configures WebSocket notifications.
	•	Request Body: url (string) and optional filters.
	•	Response: saved configuration.

### Find Websocket
	•	Method & Path: GET /websocket/find/{instance}
	•	Purpose: Retrieves the WebSocket configuration.
	•	Response: configuration object.

⸻

## SQS

Amazon SQS integration for queueing events.

### Set SQS
	•	Method & Path: POST /sqs/set/{instance}
	•	Purpose: Configures AWS SQS for event notifications.
	•	Request Body: queueUrl (string) and list of events.
	•	Response: saved configuration.

### Find SQS
	•	Method & Path: GET /sqs/find/{instance}
	•	Purpose: Returns the SQS configuration.
	•	Response: configuration or 404 if not set.

⸻

## RabbitMQ

Integration with RabbitMQ message broker.

### Set RabbitMQ
	•	Method & Path: POST /rabbitmq/set/{instance}
	•	Purpose: Configures RabbitMQ for event publishing.
	•	Request Body: url (string) and events (array of strings).
	•	Response: saved configuration.

### Find RabbitMQ
	•	Method & Path: GET /rabbitmq/find/{instance}
	•	Purpose: Retrieves the RabbitMQ configuration for an instance.
	•	Response: configuration object.

⸻

## Usage Notes
	•	Authentication: All endpoints require an apikey header containing your Evolution API key unless explicitly stated otherwise.
	•	Instance Identifier: Many paths include {instance}. Supply either the instance name or ID.
	•	Rate Limits: The documentation does not specify rate limits, but it is good practice to throttle requests to avoid being blocked.
	•	Errors: A 404 response typically indicates that the given resource does not exist, while 403 denotes invalid credentials or insufficient permissions.

⸻

This cleaned reference should be ready for ingestion into a RAG pipeline. Use the category and endpoint headings as retrieval anchors. Detailed examples and generated code have been omitted to focus on the core API structure.