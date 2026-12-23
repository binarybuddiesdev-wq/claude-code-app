import type { ChatSummary } from "../../../shared/ipc";
import { Dialog } from "../../ui/Dialog";

/** F8: deleting always asks. */
export function DeleteDialog(props: {
  readonly chats: readonly ChatSummary[];
  readonly onDelete: (chatIds: readonly string[]) => void;
  readonly onClose: () => void;
}) {
  const [first, ...more] = props.chats;
  if (first === undefined) return null;
  const isOne = more.length === 0;
  return (
    <Dialog
      title={
        isOne
          ? "Delete this chat?"
          : `Delete ${String(props.chats.length)} chats?`
      }
      confirm={isOne ? "Delete chat" : "Delete chats"}
      isEscapable
      onConfirm={() => {
        props.onDelete(props.chats.map((chat) => chat.chatId));
        props.onClose();
      }}
      onCancel={props.onClose}
    >
      <p>
        {isOne
          ? `“${first.title}” and its history are`
          : "They and their history are"}{" "}
        removed from this app. Files in the folder are not touched.
      </p>
    </Dialog>
  );
}
