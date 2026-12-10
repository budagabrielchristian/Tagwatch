import { Fragment } from "react";
import { PHOTO_CREDITS } from "@/mocks/photo-credits";

/**
 * Creditele fotografiilor demo (le cer licențele CC BY și CC BY-SA): un rând în subsol,
 * cu autorii și licențele la un click distanță.
 */
export function PhotoCredits() {
  return (
    <details className="group/credits">
      <summary className="w-fit cursor-pointer list-none underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink">
        Fotografiile demo sunt de pe Wikimedia Commons, cu licențe libere. Vezi autorii
      </summary>
      <p className="mt-2 max-w-[90ch]">
        {PHOTO_CREDITS.map((c, i) => (
          <Fragment key={c.key}>
            {i > 0 && "; "}
            <a href={c.page} target="_blank" rel="noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-ink">
              {c.subject}
            </a>
            , {c.by},{" "}
            <a href={c.licenceUrl} target="_blank" rel="noreferrer" className="hover:text-ink">
              {c.licence}
            </a>
            {c.adapted ? " (marca acoperită)" : ""}
          </Fragment>
        ))}
        .
      </p>
    </details>
  );
}
