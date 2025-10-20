sap.ui.define([
    "sap/ui/test/opaQunit",
    "./pages/JourneyRunner"
], function (opaTest, runner) {
    "use strict";

    function journey() {
        QUnit.module("First journey");

        opaTest("Start application", function (Given, When, Then) {
            Given.iStartMyApp();

            Then.onTheZPR_DEP_NAO_IDENTList.iSeeThisPage();

        });


        opaTest("Navigate to ObjectPage", function (Given, When, Then) {
            // Note: this test will fail if the ListReport page doesn't show any data
            
            When.onTheZPR_DEP_NAO_IDENTList.onFilterBar().iExecuteSearch();
            
            Then.onTheZPR_DEP_NAO_IDENTList.onTable().iCheckRows();

            When.onTheZPR_DEP_NAO_IDENTList.onTable().iPressRow(0);
            Then.onTheZPR_DEP_NAO_IDENTObjectPage.iSeeThisPage();

        });

        opaTest("Teardown", function (Given, When, Then) { 
            // Cleanup
            Given.iTearDownMyApp();
        });
    }

    runner.run([journey]);
});