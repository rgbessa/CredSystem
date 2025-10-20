sap.ui.define(['sap/fe/test/ObjectPage'], function(ObjectPage) {
    'use strict';

    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ObjectPage(
        {
            appId: 'credsystem.zui5depnaoident',
            componentId: 'ZPR_DEP_NAO_IDENTObjectPage',
            contextPath: '/ZPR_DEP_NAO_IDENT'
        },
        CustomPageDefinitions
    );
});