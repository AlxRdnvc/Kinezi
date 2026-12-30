import { createRoot } from "react-dom/client";
import { LocalTable } from "./local/LocalTable.tsx";
import "./styles.css";
import "./theme.css";
import { localText } from "./i18n/sr.ts";
import { NewMatch } from "./local/NewMatch.tsx";

const root = document.getElementById("root");
if (root) createRoot(root).render(<LocalTable preview={{ Setup: NewMatch, labels: localText }} />);

import "./design/club.css";
