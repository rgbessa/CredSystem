sap.ui.define([
    "credsystem/zui5depnaoident/utils/ExcelValidator",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/Text",
    "sap/m/VBox",
    "sap/ui/unified/FileUploader",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/ui/core/BusyIndicator"
], function(
    ExcelValidator, Dialog, Button, Text, VBox,
    FileUploader, MessageBox, MessageToast, BusyIndicator
) {
    "use strict";

    console.log("[ImportExcelHandler] Módulo carregado com sucesso!");

    let _oUploadDialog = null;
    let _oFileUploader = null;
    let _oController = null;

    const FIELD_MAPPING = {
        BUKRS: "CompanyCode",
        GJAHR: "FiscalYear",
        AWITEM: "ReferenceDocumentItem",
        BELNR: "AccountingDocument",
        BUDAT: "PostingDate",
        KOART: "FinancialAccountType",
        KUNNR: "Customer",
        NETDT: "NetDueDate",
        XBLNR: "DocumentReferenceId",
        BLARD: "AccountingDocumentType",
        UMSKZ: "SpecialGLCode",
        CUR: "BalanceTransactionCurrency",
        TSL: "AmountInBalanceTransacCrcy",
        HBKID: "HouseBank",
        ZLSCH: "PaymentMethod"
    };

    const FIELD_TYPES = {
        PostingDate: "date",
        NetDueDate: "date",
        AmountInBalanceTransacCrcy: "amount"
    };

    function createUploadDialog() {
        _oFileUploader = new FileUploader({
            fileType: ["xlsx", "xls"],
            buttonText: "Selecionar Arquivo",
            tooltip: "Selecione um arquivo Excel",
            maximumFileSize: 10,
            change: function(oEvent) {
                const aFiles = oEvent.getParameter("files");
                if (aFiles && aFiles.length > 0) {
                    const oFile = aFiles[0];
                    if (!oFile.name.match(/\.(xlsx|xls)$/i)) {
                        MessageBox.error("Selecione um arquivo Excel (.xlsx ou .xls)");
                        _oFileUploader.clear();
                    } else {
                        MessageToast.show("Arquivo selecionado: " + oFile.name);
                    }
                }
            }
        });

        _oUploadDialog = new Dialog({
            title: "Importar Dados - Depósitos Não Identificados",
            type: "Standard",
            contentWidth: "600px",
            content: new VBox({
                spacing: "1rem",
                class: "sapUiMediumMargin",
                items: [
                    new Text({ text: "Selecione um arquivo Excel com os dados.", wrapping: true })
                        .addStyleClass("sapUiSmallMarginBottom"),
                    new Text({ text: "Campos obrigatórios: BUKRS, GJAHR, AWITEM, BELNR", wrapping: true })
                        .addStyleClass("sapUiSmallText sapUiTextWarning"),
                    _oFileUploader
                ]
            }),
            buttons: [
                new Button({ text: "Processar", type: "Emphasized", press: onProcessFile }),
                new Button({ text: "Cancelar", press: function() { _oUploadDialog.close(); _oFileUploader.clear(); } })
            ]
        });

        if (_oController && _oController.getView) {
            _oController.getView().addDependent(_oUploadDialog);
        }

        return _oUploadDialog;
    }

    async function onProcessFile() {
        if (!_oFileUploader.getValue()) {
            MessageBox.warning("Nenhum arquivo selecionado");
            return;
        }

        const aFiles = _oFileUploader.oFileUpload && _oFileUploader.oFileUpload.files;
        if (!aFiles || aFiles.length === 0) {
            MessageBox.warning("Nenhum arquivo selecionado");
            return;
        }

        const oFile = aFiles[0];
        _oUploadDialog.close();
        BusyIndicator.show();

        try {
            console.log("[ImportExcel] Carregando XLSX...");
            await ExcelValidator.ensureXLSXLoaded();
            
            console.log("[ImportExcel] Lendo arquivo:", oFile.name);
            const aRawData = await ExcelValidator.readExcelFile(oFile);
            
            console.log("[ImportExcel] Validando dados...");
            const oResult = ExcelValidator.validateExcelData(aRawData);
            
            if (oResult.errors && oResult.errors.length > 0) {
                console.log("[ImportExcel] Erros encontrados:", oResult.errors.length);
                showValidationErrors(oResult.errors);
                BusyIndicator.hide();
                return;
            }

            console.log("[ImportExcel] Validação OK, registros válidos:", oResult.validRows.length);
            
            BusyIndicator.hide();
            
            const sConfirmed = await showConfirmDialog(
                `Validação OK!\n\n${oResult.validRows.length} registro(s) pronto(s).\n\nEnviar para o servidor?`
            );
            
            if (sConfirmed === MessageBox.Action.OK) {
                BusyIndicator.show();
            }

            if (sConfirmed !== MessageBox.Action.OK) {
                return;
            }

            await sendToBackend(oResult.validRows, oFile);

        } catch (oError) {
            handleError(oError);
        }
    }

    function ensureDateFormat(vValue) {
        if (vValue === null || vValue === undefined) return null;
        const sValue = vValue.toString().trim();
        if (/^\d{8}$/.test(sValue)) return sValue;
        if (/^\d{4}-\d{2}-\d{2}$/.test(sValue)) return sValue.replace(/-/g, "");
        if (/^\d+$/.test(sValue)) {
            const iNum = parseInt(sValue);
            if (iNum > 0 && iNum < 60000) {
                try {
                    const oDate = new Date((iNum - 25569) * 86400 * 1000);
                    if (!isNaN(oDate.getTime())) {
                        const sYear = oDate.getFullYear().toString();
                        const sMonth = String(oDate.getMonth() + 1).padStart(2, '0');
                        const sDay = String(oDate.getDate()).padStart(2, '0');
                        const sResult = sYear + sMonth + sDay;
                        if (/^\d{8}$/.test(sResult)) return sResult;
                    }
                } catch (e) {
                    console.warn("[ImportExcel] Erro ao converter série do Excel:", iNum);
                }
            }
        }
        return null;
    }

    async function sendToBackend(aValidRows, oFile) {
        try {
            const oModel = _oController.getModel();
            const sServiceUrl = oModel.sServiceUrl.replace(/\/$/, "");
            const sUrlCreate = `${sServiceUrl}/ZPR_DEP_NAO_IDENT`;

            const sCsrfToken = await getCsrfToken(sServiceUrl);

            let iSuccess = 0;
            let aErrors = [];

            console.log("[ImportExcel] Enviando", aValidRows.length, "registros...");

            for (let i = 0; i < aValidRows.length; i++) {
                try {
                    const oRow = aValidRows[i];
                    const oMappedRow = {};
                    Object.keys(oRow).forEach(sKey => {
                        const sMappedKey = FIELD_MAPPING[sKey] || sKey;
                        let vValue = oRow[sKey];
                        if (vValue !== null && vValue !== undefined) {
                            const sFieldType = FIELD_TYPES[sMappedKey];
                            if (sFieldType === "date") {
                                const sConvertedDate = ensureDateFormat(vValue);
                                if (sConvertedDate) {
                                    vValue = sConvertedDate;
                                    console.log(`[ImportExcel] Data ${sMappedKey} convertida para: ${vValue}`);
                                } else {
                                    vValue = null;
                                    console.warn(`[ImportExcel] Data ${sMappedKey} inválida, será enviada como null`);
                                }
                            } else if (sFieldType === "amount") {
                                if (typeof vValue !== "number") vValue = parseFloat(vValue);
                            } else {
                                vValue = vValue.toString();
                            }
                        }
                        oMappedRow[sMappedKey] = vValue;
                    });

                    console.log(`[ImportExcel] Enviando registro ${i + 1}/${aValidRows.length}...`);
                    console.log("[ImportExcel] Dados mapeados:", oMappedRow);

                    const response = await fetch(sUrlCreate, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "x-csrf-token": sCsrfToken,
                            "Accept": "application/json"
                        },
                        body: JSON.stringify(oMappedRow),
                        credentials: "same-origin"
                    });

                    if (!response.ok) {
                        const json = await response.json().catch(() => null);
                        const msgErro = json && json.error && json.error.message ? json.error.message : "Erro ao criar";
                        console.error(`[ImportExcel] Erro no registro ${i + 1}:`, msgErro);
                        aErrors.push(`Linha ${i + 1}: ${msgErro}`);
                    } else {
                        iSuccess++;
                        console.log(`[ImportExcel] Registro ${i + 1} criado com sucesso`);
                    }
                } catch (oError) {
                    console.error(`[ImportExcel] Exceção no registro ${i + 1}:`, oError);
                    aErrors.push(`Linha ${i + 1}: ${oError.message}`);
                }
            }

            BusyIndicator.hide();

            if (aErrors.length > 0) {
                const sMsg = `${iSuccess}/${aValidRows.length} registros criados com sucesso.\n\n${aErrors.length} erro(s):\n${aErrors.join("\n")}`;
                MessageBox.warning(sMsg, { title: "Resultado Parcial" });
            } else {
                MessageBox.success(`${aValidRows.length} registro(s) criado(s) com sucesso!`, { title: "Sucesso" });
                _oFileUploader.clear();
            }

        } catch (oError) {
            handleError(oError);
        }
    }

    async function getCsrfToken(sServiceUrl) {
        try {
            const response = await fetch(`${sServiceUrl}/`, {
                method: "HEAD",
                headers: { "X-CSRF-Token": "Fetch" },
                credentials: "same-origin"
            });
            return response.headers.get("x-csrf-token") || "";
        } catch (_) {
            return "";
        }
    }

    function showValidationErrors(aErrors) {
        const iMax = 20;
        const aDisplay = aErrors.slice(0, iMax);
        const sExtra = aErrors.length > iMax ? `\n\n... e mais ${aErrors.length - iMax} erro(s)` : "";
        MessageBox.error(`${aErrors.length} erro(s):\n\n${aDisplay.join("\n")}${sExtra}`, { title: "Erros de Validação" });
    }

    function handleError(oError) {
        BusyIndicator.hide();
        const sMsg = oError && oError.message ? oError.message : "Erro ao processar arquivo";
        MessageBox.error(sMsg, { title: "Erro no Upload" });
        console.error("[ImportExcel]", oError);
    }

    function showConfirmDialog(sMessage) {
        return new Promise((resolve) => {
            MessageBox.confirm(sMessage, {
                title: "Confirmação",
                onClose: function(sAction) {
                    resolve(sAction);
                }
            });
        });
    }

    return {
        onImportExcel: function(oContext, aSelectedContexts) {
            _oController = this;
            if (!_oUploadDialog) {
                _oUploadDialog = createUploadDialog();
            }
            _oUploadDialog.open();
        }
    };
});
