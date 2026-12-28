// Entry point: the legacy stylesheet, the rules replacing its fixed inline styles, the page.
import "./styles/legacy.css";
import "./styles/static.css";
import { mount } from "./ui/app";

console.debug("consumer-credit: boot");
mount(document);
