import { Icon } from "../../ui/icons";
import { Menu } from "../../ui/Menu";
import { ZOOMS, zoomStep, type Zoom } from "./zoom";

const percent = (scale: number) => `${String(Math.round(scale * 100))}%`;

export function ZoomMenu(props: {
  readonly zoom: Zoom;
  /** The size on screen now, also when it is fitted. */
  readonly shown: number;
  readonly onZoom: (zoom: Zoom) => void;
}) {
  const { zoom, shown, onZoom } = props;
  const action = (id: string, label: string, to: Zoom) => ({
    id,
    label,
    isAction: true,
    onSelect: () => {
      onZoom(to);
    },
  });
  return (
    <Menu
      label="Zoom"
      align="end"
      button={
        <>
          {percent(shown)} <Icon name="chevronDown" />
        </>
      }
      items={[
        action("in", "Zoom in", zoomStep(shown, 1)),
        action("out", "Zoom out", zoomStep(shown, -1)),
        {
          id: "fit",
          label: "Zoom to fit",
          isSeparated: true,
          isSelected: zoom === "fit",
          onSelect: () => {
            onZoom("fit");
          },
        },
        ...ZOOMS.map((each) => ({
          id: percent(each),
          label: percent(each),
          isSelected: zoom === each,
          onSelect: () => {
            onZoom(each);
          },
        })),
      ]}
    />
  );
}
