import { randomInt } from "node:crypto";
import { deal } from "@kinezi/engine";

export const secureDeal = () => deal(randomInt);
