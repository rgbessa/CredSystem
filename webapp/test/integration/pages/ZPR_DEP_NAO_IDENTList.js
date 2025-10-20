sap.ui.define(['sap/fe/test/ListReport'], function(ListReport) {
    'use strict';

    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ListReport(
        {
            appId: 'credsystem.zui5depnaoident',
            componentId: 'ZPR_DEP_NAO_IDENTList',
            contextPath: '/ZPR_DEP_NAO_IDENT'
        },
        CustomPageDefinitions
    );
});