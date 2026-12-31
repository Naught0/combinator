import { Toaster as Sonner } from "sonner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faExclamation,
  faInfo,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import "@/style/toaster.css";

const icons = {
  success: <FontAwesomeIcon icon={faCheck} />,
  info: <FontAwesomeIcon icon={faInfo} />,
  warning: <FontAwesomeIcon icon={faTriangleExclamation} />,
  error: <FontAwesomeIcon icon={faExclamation} />,
  close: <FontAwesomeIcon icon={faXmark} />,
};

/** Where toasts show up. Their look lives in style/toaster.css. */
export const Toaster = () => (
  <Sonner
    theme="dark"
    position="top-center"
    className="app-toaster"
    icons={icons}
    closeButton
  />
);
