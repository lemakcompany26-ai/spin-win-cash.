
document.addEventListener("DOMContentLoaded", () => {
  const spinButton = document.getElementById("spinButton");
  const wheel = document.getElementById("prizeWheel");
  const spinMessage = document.getElementById("spinMessage");
  const quizArea = document.getElementById("quizArea");
  const quizMessage = document.getElementById("quizMessage");
  const chatForm = document.getElementById("chatForm");
  const chatInput = document.getElementById("chatInput");
  const chatMessages = document.getElementById("chatMessages");

  let rotation = 0;
  let currentQuestion = null;
  let submittingAnswer = false;
  let quizCompleted = false;
  let mediaRecorder = null;
  let recordedChunks = [];

  // The wheel remains locked until the server confirms quiz completion.
  if (spinButton) {
    spinButton.disabled = true;
    spinButton.textContent = "Complete the quiz first";
  }

  function setWheelUnlocked(unlocked) {
    quizCompleted = unlocked;

    if (spinButton) {
      spinButton.disabled = !unlocked;
      spinButton.textContent = unlocked ? "SPIN NOW" : "Complete the quiz first";
    }
  }

  function updateProgress(number, total) {
    const progressLabel = document.getElementById("questionProgress");
    const progressBar = document.getElementById("progressBar");

    if (progressLabel) {
      progressLabel.textContent = `Question ${number} of ${total}`;
    }

    if (progressBar) {
      progressBar.style.width = `${Math.min((number / total) * 100, 100)}%`;
    }
  }

  async function loadQuestion() {
    try {
      const result = await API.currentQuestion();

      if (result.completed || result.canSpin) {
        setWheelUnlocked(true);
        quizArea.textContent = "Congratulations! You have completed the quiz. The prize wheel is unlocked.";
        updateProgress(10, 10);
        return;
      }

      currentQuestion = result.question;

      if (!currentQuestion) {
        quizArea.textContent = "No quiz questions are available right now.";
        return;
      }

      renderQuestion(result);
    } catch (error) {
      quizArea.textContent = error.message || "Unable to load the quiz. Please try again.";
    }
  }

  function renderQuestion(result) {
    const q = currentQuestion;
    const number = Number(q.number || result.questionNumber || 1);
    const total = 10;

    updateProgress(number, total);

    quizArea.replaceChildren();

    const heading = document.createElement("h3");
    heading.textContent = q.text || "Answer this question";

    const instruction = document.createElement("p");
    instruction.textContent = "Choose the correct answer to continue.";

    quizArea.append(heading, instruction);

    (q.options || []).forEach(option => {
      const button = document.createElement("button");

      button.className = "quiz-option";
      button.type = "button";
      button.textContent = option.text;
      button.addEventListener("click", () => submitAnswer(option.id));

      quizArea.appendChild(button);
    });
  }

  async function submitAnswer(optionId) {
    if (submittingAnswer || !currentQuestion) return;

    submittingAnswer = true;

    quizArea.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    showMessage(quizMessage, "Checking your answer...");

    try {
      const result = await API.answerQuestion({
        questionId: currentQuestion.id,
        optionId
      });

      if (result.completed || result.canSpin) {
        setWheelUnlocked(true);

        quizArea.replaceChildren();

        const heading = document.createElement("h3");
        heading.textContent = "Quiz completed!";

        const message = document.createElement("p");
        message.textContent = result.message || "Your quiz has been completed successfully. The wheel is now unlocked.";

        quizArea.append(heading, message);

        updateProgress(10, 10);
        showMessage(quizMessage, "You can now spin the wheel!");
        return;
      }

      showMessage(
        quizMessage,
        result.message || "Your answer has been recorded."
      );

      await loadQuestion();

    } catch (error) {
      showMessage(
        quizMessage,
        error.message || "Unable to submit your answer.",
        true
      );

      quizArea.querySelectorAll("button").forEach(button => {
        button.disabled = false;
      });
    } finally {
      submittingAnswer = false;
    }
  }

  // SPIN THE PRIZE WHEEL
  spinButton?.addEventListener("click", async () => {
    if (!quizCompleted) {
      showMessage(spinMessage, "Complete all 10 quiz questions first.", true);
      return;
    }

    spinButton.disabled = true;
    showMessage(spinMessage, "Processing your spin...");

    try {
      const result = await API.spin();
      const segment = Number(result.segmentIndex);

      if (!Number.isInteger(segment) || segment < 0 || segment > 7) {
        throw new Error("Invalid wheel result received from the server.");
      }

      if (!wheel) {
        throw new Error("Prize wheel could not be found.");
      }

      const segmentAngle = 360 / 8;
      const targetAngle = 360 - (segment * segmentAngle + segmentAngle / 2);
      const currentAngle = rotation % 360;

      rotation += (5 * 360) + ((targetAngle - currentAngle + 360) % 360);

      wheel.style.transition = "transform 4.2s cubic-bezier(0.15, 0.75, 0.15, 1)";
      wheel.style.transform = `rotate(${rotation}deg)`;

      window.setTimeout(() => {
        showMessage(
          spinMessage,
          result.message || `Result: ${result.prizeLabel || "Please check your reward status."}`
        );

        // The server decides whether another spin is allowed.
        spinButton.disabled = !result.canSpinAgain;
      }, 4300);

    } catch (error) {
      showMessage(
        spinMessage,
        error.message || "Unable to spin right now.",
        true
      );

      spinButton.disabled = false;
    }
  });

  // COMMUNITY MESSAGES
  function renderChatMessage(message) {
    const item = document.createElement("div");
    item.className = "chat-message";

    const author = document.createElement("strong");
    author.textContent = `${message.displayName || "Community member"}: `;

    item.appendChild(author);

    if (message.message) {
      const body = document.createElement("span");
      body.textContent = message.message;
      item.appendChild(body);
    }

    if (message.mediaUrl && message.mediaType === "image") {
      const image = document.createElement("img");
      image.src = message.mediaUrl;
      image.alt = "Community upload";
      image.loading = "lazy";
      image.style.maxWidth = "220px";
      image.style.display = "block";
      item.appendChild(image);
    }

    if (message.mediaUrl && message.mediaType === "audio") {
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.src = message.mediaUrl;
      item.appendChild(audio);
    }

    return item;
  }

  async function loadMessages() {
    if (!chatMessages) return;

    try {
      const result = await API.messages();

      chatMessages.replaceChildren();

      (result.messages || []).forEach(message => {
        chatMessages.appendChild(renderChatMessage(message));
      });

      if (!result.messages || result.messages.length === 0) {
        chatMessages.textContent = "No community messages yet. Be the first to comment!";
      }

      chatMessages.scrollTop = chatMessages.scrollHeight;

    } catch (error) {
      chatMessages.textContent = "Community messages are temporarily unavailable.";
    }
  }

  // Add image upload and voice recording controls.
  if (chatForm && chatInput) {
    const mediaControls = document.createElement("div");
    mediaControls.className = "chat-media-controls";

    const imageInput = document.createElement("input");
    imageInput.type = "file";
    imageInput.accept = "image/jpeg,image/png,image/webp";
    imageInput.setAttribute("aria-label", "Upload an image");

    const recordButton = document.createElement("button");
    recordButton.type = "button";
    recordButton.textContent = "Record voice";

    const mediaStatus = document.createElement("span");
    mediaStatus.setAttribute("aria-live", "polite");

    mediaControls.append(imageInput, recordButton, mediaStatus);
    chatForm.appendChild(mediaControls);

    imageInput.addEventListener("change", async () => {
      const file = imageInput.files[0];
      if (!file) return;

      if (file.size > 5 * 1024 * 1024) {
        alert("Please choose an image smaller than 5 MB.");
        imageInput.value = "";
        return;
      }

      try {
        mediaStatus.textContent = "Uploading image...";
        await API.sendMedia(file);
        mediaStatus.textContent = "Image uploaded.";
        imageInput.value = "";
        await loadMessages();
      } catch (error) {
        mediaStatus.textContent = error.message || "Image upload failed.";
      }
    });

    recordButton.addEventListener("click", async () => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
        recordButton.textContent = "Record voice";
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        mediaStatus.textContent = "Voice recording is not supported by this browser.";
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

        recordedChunks = [];
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = event => {
          if (event.data.size > 0) recordedChunks.push(event.data);
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach(track => track.stop());

          const blob = new Blob(recordedChunks, {
            type: mediaRecorder.mimeType || "audio/webm"
          });

          if (blob.size > 5 * 1024 * 1024) {
            mediaStatus.textContent = "Recording is too large.";
            return;
          }

          const audioFile = new File(
            [blob],
            `voice-${Date.now()}.webm`,
            { type: blob.type }
          );

          try {
            mediaStatus.textContent = "Uploading voice message...";
            await API.sendMedia(audioFile);
            mediaStatus.textContent = "Voice message uploaded.";
            await loadMessages();
          } catch (error) {
            mediaStatus.textContent = error.message || "Voice upload failed.";
          }
        };

        mediaRecorder.start();
        recordButton.textContent = "Stop recording";
        mediaStatus.textContent = "Recording...";

      } catch (error) {
        mediaStatus.textContent = "Microphone permission was denied or unavailable.";
      }
    });
  }

  // SEND TEXT COMMENT
  chatForm?.addEventListener("submit", async event => {
    event.preventDefault();

    const message = chatInput.value.trim();
    if (!message) return;

    const sendButton = chatForm.querySelector('button[type="submit"]');
    if (sendButton) sendButton.disabled = true;

    try {
      await API.sendMessage(message);
      chatInput.value = "";
      await loadMessages();

    } catch (error) {
      alert(error.message || "Message could not be sent.");

    } finally {
      if (sendButton) sendButton.disabled = false;
    }
  });

  // INITIAL PAGE LOAD
  setWheelUnlocked(false);
  loadQuestion();
  loadMessages();

  // Refresh community comments periodically.
  window.setInterval(loadMessages, 15000);
});
