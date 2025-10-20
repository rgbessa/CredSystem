sap.ui.define([
    "sap/fe/test/JourneyRunner",
	"credsystem/zui5depnaoident/test/integration/pages/ZPR_DEP_NAO_IDENTList",
	"credsystem/zui5depnaoident/test/integration/pages/ZPR_DEP_NAO_IDENTObjectPage"
], function (JourneyRunner, ZPR_DEP_NAO_IDENTList, ZPR_DEP_NAO_IDENTObjectPage) {
    'use strict';

    var runner = new JourneyRunner({
        launchUrl: sap.ui.require.toUrl('credsystem/zui5depnaoident') + '/test/flp.html#app-preview',
        pages: {
			onTheZPR_DEP_NAO_IDENTList: ZPR_DEP_NAO_IDENTList,
			onTheZPR_DEP_NAO_IDENTObjectPage: ZPR_DEP_NAO_IDENTObjectPage
        },
        async: true
    });

    return runner;
});

