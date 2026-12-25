import { useEffect, useState } from "react";
import styles from "./preview.module.css";
import { slidesOf } from "./slides";

/** PowerPoint, as the words on each slide; drawing slides needs a library we lack. */
export function SlideText(props: {
  readonly bytes: Uint8Array;
  readonly onFail: () => void;
}) {
  const { bytes, onFail } = props;
  const [slides, setSlides] = useState<readonly (readonly string[])[]>();
  useEffect(() => {
    let isOpen = true;
    slidesOf(bytes)
      .then((found) => {
        if (isOpen) setSlides(found);
      })
      .catch(() => {
        if (isOpen) onFail();
      });
    return () => {
      isOpen = false;
    };
  }, [bytes, onFail]);
  return (
    <div className={styles["pages"]} tabIndex={0}>
      {slides?.map((lines, index) => (
        <section key={index} className={styles["slide"]}>
          <h3>
            Slide {index + 1} / {slides.length}
          </h3>
          {lines.map((line, at) => (
            <p key={at}>{line}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
