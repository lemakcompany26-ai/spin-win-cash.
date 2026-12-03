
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
  let questionCount = 0;
  let score = 0;
  let submittingAnswer = false;

  async function loadQuestion() {
    try {
      const result = await API.currentQuestion();
      currentQuestion = result.question;
      if (!currentQuestion) {
        quizArea.textContent = "There are no available questions right now.";
        return;
      }
      renderQuestion();
    } catch (error) {
      quizArea.textContent = error.message || "Sign in to load the quiz.";
    }
  }

  function renderQuestion() {
    const q = currentQuestion;
    document.getElementById("questionProgress").textContent =
      `Question ${q.number || questionCount + 1} of ${q.total || 40}`;
    document.getElementById("scoreProgress").textContent = `Score: ${score}`;
    const progress = ((q.number || questionCount + 1) / (q.total || 40)) * 100;
    document.getElementById("progressBar").style.width = `${Math.min(progress, 100)}%`;

    quizArea.replaceChildren();

    const heading = document.createElement("h3");
    heading.textContent = q.text;
    quizArea.appendChild(heading);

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

    quizArea.querySelectorAll("button").forEach(button => button.disabled = true);
    showMessage(quizMessage, "Submitting answer...");

    try {
      const result = await API.answerQuestion({
        questionId: currentQuestion.id,
        optionId
      });

      questionCount += 1;
      if (result.correct) score += 1;

      showMessage(
        quizMessage,
        result.message || (result.correct ? "Correct answer." : "Answer recorded.")
      );

      document.getElementById("scoreProgress").textContent = `Score: ${score}`;

      if (result.completed) {
        quizArea.replaceChildren();
        const heading = document.createElement("h3");
        heading.textContent = "Quiz completed";
        const resultText = document.createElement("p");
        resultText.textContent = result.message || "Your quiz result has been recorded.";
        quizArea.append(heading, resultText);
        document.getElementById("progressBar").style.width = "100%";
        return;
      }

      await loadQuestion();
    } catch (error) {
      showMessage(quizMessage, error.message || "Could not submit answer.", true);
      quizArea.querySelectorAll("button").forEach(button => button.disabled = false);
    } finally {
      submittingAnswer = false;
    }
  }

  spinButton?.addEventListener("click", async () => {
    spinButton.disabled = true;
    showMessage(spinMessage, "Requesting a result...");

    try {
      /*
        The server decides the result. The browser only animates
        the wheel to the segment returned by the server.
      */
      const result = await API.spin();
      const segment = Number(result.segmentIndex);

      if (!Number.isInteger(segment) || segment < 0 || segment > 7) {
        throw new Error("The server returned an invalid wheel result.");
      }

      const segmentAngle = 360 / 8;
      const targetAngle = 360 - (segment * segmentAngle + segmentAngle / 2);
      const currentAngle = rotation % 360;
      const extraSpins = 5 * 360;
      rotation += extraSpins + ((targetAngle - currentAngle + 360) % 360);

      wheel.style.transform = `rotate(${rotation}deg)`;

      window.setTimeout(() => {
        showMessage(
          spinMessage,
          result.message || `Your recorded result: ${result.prizeLabel || "See your account"}`
        );
        spinButton.disabled = false;
      }, 4200);
    } catch (error) {
      showMessage(spinMessage, error.message || "Unable to spin right now.", true);
      spinButton.disabled = false;
    }
  });

  async function loadMessages() {
    try {
      const result = await API.messages();
      chatMessages.replaceChildren();

      (result.messages || []).forEach(message => {
        const item = document.createElement("div");
        item.className = "chat-message";

        const author = document.createElement("strong");
        author.textContent = `${message.displayName || "Member"}: `;

        const body = document.createElement("span");
        body.textContent = message.message || "";

        item.append(author, body);
        chatMessages.appendChild(item);
      });

      chatMessages.scrollTop = chatMessages.scrollHeight;
    } catch (error) {
      chatMessages.textContent = error.message || "Sign in to view messages.";
    }
  }

  chatForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const message = chatInput.value.trim();
    if (!message) return;

    const sendButton = chatForm.querySelector("button");
    sendButton.disabled = true;

    try {
      await API.sendMessage(message);
      chatInput.value = "";
      await loadMessages();
    } catch (error) {
      alert(error.message || "Message could not be sent.");
    } finally {
      sendButton.disabled = false;
    }
  });

  loadQuestion();
  loadMessages();
});
