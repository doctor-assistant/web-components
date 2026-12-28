import { createStore } from "@stencil/store";

const { state, onChange } = createStore({
  status: "initial",
  telemedicine: false,
  openModalConfig: false,
  openModalSpecialty: false,
  openTutorialPopup: false,
  openMenu: false,
  isOpenMenuToCancelAnimation: false,
  isChecked: false,
  chooseModality: false,
  microphonePermission: false,
  availableMicrophones: [],
  defaultMicrophone: "",
  recordingTime: 0,
  specialtyList: [],
  chooseSpecialty: "",
  specialtyTitle: "",
  defaultSpecialty: "",
  isSpecialtyLoading: false,
  isProcessingChunk: false,
  reportSchema: undefined,
  prescriptionData: undefined,
});

export default state;
export { onChange };
