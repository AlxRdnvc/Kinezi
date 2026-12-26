import { createRoot } from "react-dom/client";
import { Network } from "./Network.tsx";
const root = document.getElementById("root");
if (root) createRoot(root).render(<Network />);
