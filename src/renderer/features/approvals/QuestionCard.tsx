import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { ApprovalDecision, Question } from "../../../shared/chat";
import type { Item } from "../../stores/apply-event";
import { Icon } from "../../ui/icons";
import styles from "./questions.module.css";
import { answerOf, answersOf, noChoice, type Choice } from "./question-answers";
import { visible } from "./visible";

type Approval = Extract<Item, { kind: "approval" }>;

/** S26: long enough that a click already on its way cannot send anything. */
const DELAY_MS = 500;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function QuestionCard(props: {
  readonly item: Approval;
  readonly questions: readonly Question[];
  /** Only the oldest open card can be answered, so none slides under the pointer. */
  readonly isActive: boolean;
  readonly onAnswer: (requestId: string, decision: ApprovalDecision) => void;
}) {
  const { requestId, answers, decision } = props.item;
  const { questions, isActive } = props;
  const [page, setPage] = useState(0);
  const [choices, setChoices] = useState<readonly Choice[]>(() =>
    questions.map(() => noChoice),
  );
  const [isReady, setReady] = useState(false);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive || decision !== undefined) return;
    // The card takes focus, never a button (05 §7).
    card.current?.focus();
    const timer = setTimeout(() => {
      setReady(true);
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isActive, decision]);

  if (decision !== undefined) {
    return (
      <dl className={styles["record"]}>
        {questions.map(({ question }) => (
          <div key={question}>
            <dt>{visible(question)}</dt>
            <dd>
              {visible(
                // Claude's words are the key, so only an answer of its own counts.
                answers !== undefined && Object.hasOwn(answers, question)
                  ? (answers[question] ?? "")
                  : "Skipped",
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  }

  const question = questions[page];
  if (question === undefined) return null;
  const choice = choices[page] ?? noChoice;
  const isLast = page === questions.length - 1;
  const isOpen = isActive && isReady;
  const title = visible(question.question);
  const selected = choice.labels.length + (choice.own.trim() === "" ? 0 : 1);

  const change = (next: Choice) => {
    const all = choices.map((each, index) => (index === page ? next : each));
    setChoices(all);
    return all;
  };
  const send = (all: readonly Choice[]) => {
    // Off the button, or Enter would act on it again before the card goes.
    card.current?.focus();
    props.onAnswer(requestId, {
      behavior: "answer",
      answers: answersOf(questions, all),
    });
  };
  // S26: Enter and Space click with no count; a double click counts past 1.
  const isOneClick = (event: MouseEvent) => event.detail === 1;
  const pick = (label: string, event: MouseEvent) => {
    // The second click of a double click lands on the next question.
    if (event.detail > 1) return;
    if (question.isMultiple) {
      const labels = choice.labels.includes(label)
        ? choice.labels.filter((each) => each !== label)
        : [...choice.labels, label];
      change({ ...choice, labels });
      return;
    }
    change({ labels: [label], own: "" });
    if (isOneClick(event) && !isLast) setPage(page + 1);
  };

  return (
    <div
      className={styles["card"]}
      ref={card}
      tabIndex={-1}
      role="group"
      aria-label={title}
    >
      <div className={styles["title"]}>{title}</div>
      <div className={styles["options"]}>
        {question.options.map((option, index) => {
          const isPicked = choice.labels.includes(option.label);
          return (
            <button
              key={option.label}
              type="button"
              className={styles["option"]}
              disabled={!isOpen}
              {...(question.isMultiple
                ? { role: "checkbox", "aria-checked": isPicked }
                : { "aria-pressed": isPicked })}
              onClick={(event) => {
                pick(option.label, event);
              }}
            >
              <span
                className={styles[question.isMultiple ? "box" : "letter"]}
                aria-hidden="true"
              >
                {question.isMultiple
                  ? isPicked && <Icon name="check" />
                  : LETTERS[index]}
              </span>
              <span className={styles["text"]}>
                <span>{visible(option.label)}</span>
                <span className={styles["about"]}>
                  {visible(option.description)}
                </span>
              </span>
              {!question.isMultiple && isPicked && <Icon name="check" />}
            </button>
          );
        })}
        <div className={styles["ownRow"]}>
          <span
            className={styles[question.isMultiple ? "box" : "letter"]}
            data-checked={choice.own.trim() !== ""}
            aria-hidden="true"
          >
            {question.isMultiple
              ? choice.own.trim() !== "" && <Icon name="check" />
              : LETTERS[question.options.length]}
          </span>
          <input
            // One box for each question, so words do not move to the next one.
            key={page}
            type="text"
            className={styles["own"]}
            aria-label="Something else"
            placeholder="Something else"
            maxLength={2000}
            disabled={!isOpen}
            value={choice.own}
            onChange={(event) => {
              const own = event.target.value;
              change({
                labels: question.isMultiple ? choice.labels : [],
                own,
              });
            }}
          />
        </div>
      </div>
      <div className={styles["footer"]}>
        {questions.length > 1 && (
          <span className={styles["pages"]}>
            <button
              type="button"
              aria-label="Previous question"
              disabled={!isOpen || page === 0}
              onClick={() => {
                setPage(page - 1);
              }}
            >
              ‹
            </button>
            {page + 1} of {questions.length}
            <button
              type="button"
              aria-label="Next question"
              disabled={!isOpen || isLast}
              onClick={() => {
                setPage(page + 1);
              }}
            >
              ›
            </button>
          </span>
        )}
        {question.isMultiple && <span>{selected} selected</span>}
        <span className={styles["spring"]} />
        <button
          type="button"
          className={styles["skip"]}
          disabled={!isOpen}
          onClick={(event) => {
            if (event.detail > 1 || (isLast && !isOneClick(event))) return;
            const all = change(noChoice);
            if (isLast) send(all);
            else setPage(page + 1);
          }}
        >
          Skip
        </button>
        {isLast && (
          <button
            type="button"
            className={styles["send"]}
            disabled={!isOpen || answerOf(question, choice) === ""}
            onClick={(event) => {
              if (isOneClick(event)) send(choices);
            }}
          >
            {questions.length > 1 ? "Send all" : "Send"}
          </button>
        )}
      </div>
    </div>
  );
}
