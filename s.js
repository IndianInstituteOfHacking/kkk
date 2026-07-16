(function () {
  // 1. File Input aur Attach Button ke styles head me inject karenge
  const style = document.createElement('style');
  style.textContent = `
    .file-upload-btn {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-2);
      flex-shrink: 0;
      transition: background .15s;
    }
    .file-upload-btn:hover {
      background: var(--bg-3);
      color: var(--text-0);
    }
    .file-upload-btn svg {
      width: 20px;
      height: 20px;
    }
    /* Hidden native file input */
    #hidden-file-input {
      display: none !important;
    }
    /* Normal Neat Box Styles for File Bubble */
    .file-bubble-container {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 2px;
      min-width: 180px;
      max-width: 240px;
    }
    .file-icon-wrapper {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.1);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    /* Mine (Sent) vs Theirs (Received) icon background contrast */
    .msg-row.mine .file-icon-wrapper {
      background: rgba(6, 35, 26, 0.15);
    }
    .file-info-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
    }
    .file-name-label {
      font-size: 13.5px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .file-download-action {
      text-decoration: none;
      color: inherit;
    }
    .file-download-action:hover .file-name-label {
      text-decoration: underline;
    }
  `;
  document.head.appendChild(style);

  // Attachment icon SVG
  const ATTACH_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`;
  // Document icon SVG inside the neat file box
  const DOC_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 18px; height: 18px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;

  // 2. DOM me input detect karne ke liye MutationObserver ka use karenge
  const observer = new MutationObserver(() => {
    const composer = document.querySelector('.composer');
    // Agar composer load ho chuka hai aur usme attach button nahi laga hai to lagayein
    if (composer && !document.getElementById('hidden-file-input')) {
      setupFileUpload(composer);
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });

  function setupFileUpload(composer) {
    // Hidden Input
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.id = 'hidden-file-input';
    document.body.appendChild(fileInput);

    // Visible Attach Button
    const attachBtn = document.createElement('button');
    attachBtn.className = 'file-upload-btn';
    attachBtn.id = 'file-upload-trigger';
    attachBtn.title = 'Send Document (Max 1MB)';
    attachBtn.innerHTML = ATTACH_ICON;

    // Is button ko Emoji button ke theek baad insert karenge
    const emojiBtn = composer.querySelector('#emoji-toggle');
    if (emojiBtn) {
      emojiBtn.parentNode.insertBefore(attachBtn, emojiBtn.nextSibling);
    } else {
      composer.insertBefore(attachBtn, composer.firstChild);
    }

    // Button click handler
    attachBtn.addEventListener('click', () => {
      fileInput.click();
    });

    // File selection handler
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const maxLimit = 1 * 1024 * 1024; // 1 MB

      // Limit check
      if (file.size > maxLimit) {
        alert("Limit reached! You cant send file bigger than 1 mb");
        fileInput.value = '';
        return;
      }

      // DOM se Active Chat ID nikalna
      const selectedChatItem = document.querySelector('.chat-item.selected');
      const activeChatId = selectedChatItem ? selectedChatItem.getAttribute('data-chat-id') : null;

      if (!activeChatId) {
        alert("Koi active chat nahi mili! Kripya kisi chat par click karein.");
        fileInput.value = '';
        return;
      }

      // Convert to Base64 and send
      const reader = new FileReader();
      reader.onload = async function (event) {
        const base64Data = event.target.result;
        await sendFileMessage(activeChatId, file.name, base64Data);
        fileInput.value = '';
      };
      reader.readAsDataURL(file);
    });
  }

  // File sending logic
  async function sendFileMessage(activeChatId, fileName, base64Data) {
    const firebase = window.__rc_firebase;

    if (!firebase) {
      alert("Firebase module ready nahi hai!");
      return;
    }

    const messageText = `📄 FILE:[${fileName}](${base64Data})`;
    const { db, ref, push, set, update } = firebase;

    const msgRef = push(ref(db, `chats/${activeChatId}/messages`));
    const now = Date.now();
    const myUid = firebase.auth.currentUser.uid;

    await set(msgRef, {
      senderId: myUid,
      text: messageText,
      createdAt: now,
      seen: false,
      deleted: false,
      edited: false,
    });

    // Meta updates
    const uids = activeChatId.split('__');
    const otherUid = uids.find(uid => uid !== myUid) || myUid;

    const chatUpdates = {};
    chatUpdates[`chats/${activeChatId}/meta/lastMessageText`] = `📁 Document: ${fileName}`;
    chatUpdates[`chats/${activeChatId}/meta/lastMessageAt`] = now;
    chatUpdates[`chats/${activeChatId}/meta/lastMessageSender`] = myUid;
    
    try {
      const unreadSnap = await firebase.get(ref(db, `chats/${activeChatId}/meta/unread/${otherUid}`));
      const currentUnread = unreadSnap.exists() ? unreadSnap.val() : 0;
      chatUpdates[`chats/${activeChatId}/meta/unread/${otherUid}`] = currentUnread + 1;
    } catch (err) {
      chatUpdates[`chats/${activeChatId}/meta/unread/${otherUid}`] = 1;
    }

    await update(ref(db), chatUpdates);
  }

  // 3. Parser jo base64 output ko clean normal sized card box me convert karega
  const contentObserver = new MutationObserver(() => {
    document.querySelectorAll('.msg-bubble').forEach(bubble => {
      const txt = bubble.textContent;
      if (txt.startsWith('📄 FILE:[')) {
        const match = txt.match(/📄 FILE:\[(.*?)\]\((.*?)\)/);
        if (match) {
          const name = match[1];
          const dataUrl = match[2];
          
          // Beautiful normal size layout injected inside bubble
          bubble.innerHTML = `
            <a href="${dataUrl}" download="${name}" class="file-download-action" target="_blank">
              <div class="file-bubble-container">
                <div class="file-icon-wrapper">
                  ${DOC_ICON}
                </div>
                <div class="file-info-text">
                  <span class="file-name-label" title="${name}">${name}</span>
                </div>
              </div>
            </a>
          `;
        }
      }
    });
  });

  contentObserver.observe(document.body, { childList: true, subtree: true });

})();