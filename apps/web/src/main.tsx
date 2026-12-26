import { createRoot } from "react-dom/client";
import { LocalTable } from "./local/LocalTable.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(<LocalTable />);
