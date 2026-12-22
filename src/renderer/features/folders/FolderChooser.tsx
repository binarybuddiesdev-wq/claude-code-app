import type { Folder } from "../../../shared/ipc";
import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";

export function FolderChooser(props: {
  readonly selected: Folder | null;
  readonly recent: readonly Folder[];
  readonly onPick: () => void;
  readonly onSelect: (folder: Folder | null) => void;
}) {
  const { selected, recent } = props;
  return (
    <Menu
      label="Folders"
      button={
        <>
          <Icon name="folder" />
          {selected?.name ?? "Choose folder"}
          <Icon name="chevronDown" />
        </>
      }
      items={[
        ...recent.map((folder) => ({
          id: folder.folderId,
          label: folder.name,
          hint: folder.path,
          icon: <Icon name="folder" />,
          isSelected: folder.folderId === selected?.folderId,
          onSelect: () => {
            props.onSelect(folder);
          },
        })),
        {
          id: "none",
          label: "No folder",
          icon: <Icon name="folder" />,
          isSelected: selected === null,
          onSelect: () => {
            props.onSelect(null);
          },
        },
        {
          id: "add",
          label: "Add folder…",
          icon: <Icon name="plus" />,
          onSelect: props.onPick,
        },
      ]}
    />
  );
}
