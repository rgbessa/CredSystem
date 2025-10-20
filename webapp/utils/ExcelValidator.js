sap.ui.define([], function() {
    "use strict";

    /**
     * ExcelValidator.js
     * Localização: webapp/utils/ExcelValidator.js
     */

    const ExcelValidator = {

        XLSX_URL: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",

        FIELD_CONFIG: {
            BUKRS: { required: true, maxLength: 4, type: "string", description: "Empresa" },
            GJAHR: { required: true, maxLength: 4, type: "year", description: "Exercício" },
            AWITEM: { required: true, maxLength: 6, type: "numeric", description: "Item" },
            BELNR: { required: true, maxLength: 10, type: "string", description: "Documento" },
            BUDAT: { required: true, type: "date", description: "Data lançamento" },
            KOART: { required: true, maxLength: 1, type: "string", description: "Tipo parceiro" },
            KUNNR: { required: true, maxLength: 10, type: "string", description: "Cliente" },
            NETDT: { required: true, type: "date", description: "Data vencimento" },
            XBLNR: { required: true, maxLength: 16, type: "string", description: "Número documento" },
            BLARD: { required: true, maxLength: 2, type: "string", description: "Tipo documento" },
            UMSKZ: { required: true, maxLength: 1, type: "string", description: "Razão especial" },
            CUR: { required: true, maxLength: 5, type: "string", description: "Moeda" },
            TSL: { required: true, type: "amount", description: "Montante" },
            HBKID: { required: true, maxLength: 5, type: "string", description: "ID banco casa" },
            ZLSCH: { required: true, maxLength: 1, type: "string", description: "Forma pagamento" }
        },

        ensureXLSXLoaded: function() {
            return new Promise((resolve, reject) => {
                if (typeof XLSX !== 'undefined') {
                    console.log("[ExcelValidator] XLSX já carregado");
                    resolve();
                    return;
                }

                console.log("[ExcelValidator] Carregando XLSX do CDN...");
                const oScript = document.createElement('script');
                oScript.src = this.XLSX_URL;
                
                oScript.onload = () => {
                    console.log("[ExcelValidator] XLSX carregado com sucesso");
                    resolve();
                };
                
                oScript.onerror = () => {
                    console.error("[ExcelValidator] Erro ao carregar XLSX");
                    reject(new Error("Falha ao carregar biblioteca XLSX"));
                };
                
                document.head.appendChild(oScript);
            });
        },

        readExcelFile: function(oFile) {
            return new Promise((resolve, reject) => {
                const oReader = new FileReader();

                oReader.onload = (e) => {
                    try {
                        console.log("[ExcelValidator] Lendo arquivo:", oFile.name);
                        const aData = new Uint8Array(e.target.result);
                        const oWorkbook = XLSX.read(aData, { type: 'array' });

                        if (!oWorkbook.SheetNames.length) {
                            throw new Error("Arquivo Excel vazio");
                        }

                        const oSheet = oWorkbook.Sheets[oWorkbook.SheetNames[0]];
                        const aRawData = XLSX.utils.sheet_to_json(oSheet, {
                            header: 1,
                            defval: ""
                        });

                        console.log("[ExcelValidator] Arquivo lido:", aRawData.length, "linhas");
                        resolve(aRawData);
                    } catch (oError) {
                        console.error("[ExcelValidator] Erro ao ler:", oError);
                        reject(oError);
                    }
                };

                oReader.onerror = () => {
                    console.error("[ExcelValidator] Erro ao ler arquivo");
                    reject(new Error("Erro ao ler arquivo"));
                };

                oReader.readAsArrayBuffer(oFile);
            });
        },

        validateExcelData: function(aRawData) {
            console.log("[ExcelValidator] Iniciando validação...");
            
            const oResult = {
                validRows: [],
                errors: []
            };

            if (!aRawData || aRawData.length < 2) {
                oResult.errors.push("Arquivo deve ter cabeçalho + pelo menos 1 linha de dados");
                return oResult;
            }

            const aHeaders = aRawData[0];
            const aHeadersNormalized = aHeaders.map(h => 
                h ? h.toString().trim().toUpperCase() : ""
            );

            console.log("[ExcelValidator] Headers encontrados:", aHeadersNormalized.length);

            const aHeaderErrors = this._validateHeaders(aHeadersNormalized);
            if (aHeaderErrors.length > 0) {
                oResult.errors.push(...aHeaderErrors);
                return oResult;
            }

            console.log("[ExcelValidator] Headers OK, validando linhas...");

            for (let i = 1; i < aRawData.length; i++) {
                const aRow = aRawData[i];

                if (this._isEmptyRow(aRow)) {
                    continue;
                }

                const oRowResult = this._validateRow(aRow, aHeadersNormalized, i + 1);

                if (oRowResult.errors.length > 0) {
                    oResult.errors.push(...oRowResult.errors);
                } else {
                    oResult.validRows.push(oRowResult.data);
                }
            }

            console.log("[ExcelValidator] Validação concluída:");
            console.log("  - Registros válidos:", oResult.validRows.length);
            console.log("  - Erros:", oResult.errors.length);

            return oResult;
        },

        _validateHeaders: function(aHeaders) {
            const aErrors = [];
            const aExpected = Object.keys(this.FIELD_CONFIG);

            if (aHeaders.length !== aExpected.length) {
                aErrors.push(`Colunas: encontrado ${aHeaders.length}, esperado ${aExpected.length}`);
                return aErrors;
            }

            for (let i = 0; i < aHeaders.length; i++) {
                if (aHeaders[i] !== aExpected[i]) {
                    aErrors.push(`Coluna ${i + 1}: encontrado '${aHeaders[i]}', esperado '${aExpected[i]}'`);
                }
            }

            return aErrors;
        },

        _validateRow: function(aRow, aHeaders, iRowNumber) {
            const oData = {};
            const aErrors = [];

            for (let iIndex = 0; iIndex < aHeaders.length; iIndex++) {
                const sHeader = aHeaders[iIndex];
                const oConfig = this.FIELD_CONFIG[sHeader];
                const sRawValue = aRow[iIndex] ? aRow[iIndex].toString().trim() : "";

                if (oConfig.required && !sRawValue) {
                    aErrors.push(`Linha ${iRowNumber}: ${sHeader} é obrigatório`);
                    continue;
                }

                if (!sRawValue) {
                    oData[sHeader] = null;
                    continue;
                }

                const oTypeResult = this._validateFieldValue(sHeader, sRawValue, oConfig, iRowNumber);

                if (oTypeResult.error) {
                    aErrors.push(oTypeResult.error);
                } else {
                    oData[sHeader] = oTypeResult.value;
                }
            }

            return { data: oData, errors: aErrors };
        },

        _validateFieldValue: function(sField, sValue, oConfig, iRowNumber) {
            try {
                if (oConfig.maxLength && sValue.length > oConfig.maxLength) {
                    return { error: `Linha ${iRowNumber}: ${sField} deve ter no máximo ${oConfig.maxLength} caracteres` };
                }

                switch (oConfig.type) {
                    case "numeric":
                        if (!/^\d+$/.test(sValue)) {
                            return { error: `Linha ${iRowNumber}: ${sField} deve ser numérico` };
                        }
                        return { value: parseInt(sValue, 10) };

                    case "year":
                        if (!/^\d{4}$/.test(sValue)) {
                            return { error: `Linha ${iRowNumber}: ${sField} deve ter 4 dígitos (ano)` };
                        }
                        const iYear = parseInt(sValue, 10);
                        if (iYear < 1900 || iYear > 2100) {
                            return { error: `Linha ${iRowNumber}: ${sField} deve estar entre 1900 e 2100` };
                        }
                        return { value: iYear };

                    case "date":
                        const sFormatted = this._parseDate(sValue);
                        if (!sFormatted) {
                            return { error: `Linha ${iRowNumber}: ${sField} formato de data inválido (DD/MM/YYYY ou YYYYMMDD)` };
                        }
                        return { value: sFormatted };

                    case "amount":
                        const fAmount = this._parseAmount(sValue);
                        if (fAmount === null) {
                            return { error: `Linha ${iRowNumber}: ${sField} deve ser um valor numérico válido` };
                        }
                        return { value: fAmount };

                    case "string":
                        return { value: sValue };

                    default:
                        return { value: sValue };
                }
            } catch (oError) {
                return { error: `Linha ${iRowNumber}: ${sField} erro ao validar` };
            }
        },

        _parseDate: function(sValue) {
            if (!sValue) return null;

            if (!isNaN(sValue)) {
                const oDate = new Date((parseInt(sValue) - 25569) * 86400 * 1000);
                return this._formatDateToSAP(oDate);
            }

            sValue = sValue.toString().trim();

            if (/^\d{8}$/.test(sValue)) {
                return sValue;
            }

            const oMatch = sValue.match(/^(\d{2})[.\/](\d{2})[.\/](\d{4})$/);
            if (oMatch) {
                return oMatch[3] + oMatch[2] + oMatch[1];
            }

            return null;
        },

        _formatDateToSAP: function(oDate) {
            const sYear = oDate.getFullYear().toString();
            const sMonth = String(oDate.getMonth() + 1).padStart(2, '0');
            const sDay = String(oDate.getDate()).padStart(2, '0');
            return sYear + sMonth + sDay;
        },

        _parseAmount: function(sValue) {
            if (!sValue) return null;

            const sAmount = sValue.toString()
                .replace(/\./g, '')
                .replace(',', '.');

            const fParsed = parseFloat(sAmount);

            if (isNaN(fParsed) || Math.abs(fParsed) >= 10000000000) {
                return null;
            }

            return fParsed;
        },

        _isEmptyRow: function(aRow) {
            return aRow.every(vCell => !vCell || vCell.toString().trim() === "");
        }
    };

    return ExcelValidator;
});