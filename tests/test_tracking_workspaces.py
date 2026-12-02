"""Workspace drill-through keeps exact source identities and calendar boundaries."""
import datetime as dt
import os
import tempfile
import time
import unittest
from unittest.mock import patch

from broccoli.model import PolicyError
from broccoli.store import Store
from broccoli.tracking import TrackingStore,day_bounds
from broccoli.tracking_reports import render as insight,inspect
from broccoli.tracking_timesheet import render as sheet
from broccoli.tracking_usage import render as usage
from broccoli.tracking_find import refine,preview


class WorkspaceTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.store=Store(self.temp.name);self.t=TrackingStore(self.store)
        self.a,self.b=day_bounds('2026-12-02')
    def tearDown(self):self.t.close();self.store.db.close();self.temp.cleanup()
    def activity(self,a,b,name='Editor',timeline='applications',**kw):
        return self.t.add_activity({'start':self.a+a,'end':self.a+b,'timeline':timeline,'group_name':name,'title':name,**kw})
    def tag(self,a,b,tags,billable=False):return self.t.save_tag({'start':self.a+a,'end':self.a+b,'tags':tags,'billable':billable})
    def test_top_inspection_uses_literal_group_identity_and_exact_day(self):
        self.activity(0,100,'Editor *');self.activity(100,300,'Editor One');self.activity(86400,86500,'Editor *')
        r=insight(self.t,self.a,self.b+86400,{'type':'top'})
        index=next(i for i,v in enumerate(r['series']) if v['name']=='Editor *')
        result=inspect(self.t,r['snapshot'],index,0)
        self.assertEqual(result['seconds'],100);self.assertEqual(result['total'],1)
        self.assertEqual(result['items'][0]['group_name'],'Editor *')
        self.assertEqual(result['definition']['until'],self.b)
    def test_custom_all_tags_inspection_preserves_series_and_global_filters(self):
        self.tag(0,100,['Client A','Project']);self.tag(100,300,['Client B','Project'])
        self.tag(300,400,['Client A','Project','Review'])
        r=insight(self.t,self.a,self.b,{'type':'custom','query':'duration>=1m','series':[{'timeline':'tags','groups':['Client A','Project'],'match':'all'}]})
        result=inspect(self.t,r['snapshot'],0)
        self.assertEqual(result['seconds'],200);self.assertEqual(result['total'],2)
        self.assertTrue(all('Client A' in v['title'] for v in result['items']))
    def test_top_tag_combination_drills_by_combination_not_single_tag_membership(self):
        self.tag(0,100,['Client','Project']);self.tag(100,300,['Client','Other'])
        r=insight(self.t,self.a,self.b,{'type':'top','timeline':'tags'})
        index=next(i for i,v in enumerate(r['series']) if 'Project' in v['name'])
        self.assertEqual(inspect(self.t,r['snapshot'],index)['seconds'],100)
    def test_website_folder_inspection_excludes_local_files(self):
        self.activity(0,100,'same','documents',url='https://same.invalid/a')
        self.activity(100,300,'same','documents',document='file:///same.pdf')
        r=insight(self.t,self.a,self.b,{'type':'top','timeline':'documents','folder':'websites'})
        result=inspect(self.t,r['snapshot'],0)
        self.assertEqual(result['seconds'],100);self.assertTrue(result['items'][0]['url'])
    def test_tagged_and_untagged_drills_are_disjoint_active_ranges(self):
        self.activity(0,300,'Active','computer');self.activity(300,500,'Away','computer');self.tag(60,180,['Work'])
        r=insight(self.t,self.a,self.b,{'type':'untagged'})
        tagged=inspect(self.t,r['snapshot'],0);untagged=inspect(self.t,r['snapshot'],1)
        self.assertEqual(tagged['seconds'],120);self.assertEqual(untagged['seconds'],180)
        self.assertEqual([(v['start']-self.a,v['end']-self.a) for v in untagged['items']],[(0,60),(180,300)])
        self.assertEqual(r['summary']['active_seconds'],300);self.assertEqual(r['summary']['tagged_seconds'],120)
    def test_refining_a_drilled_subset_never_reintroduces_other_apps(self):
        self.activity(0,100,'Editor',title='Draft');self.activity(100,300,'Browser',title='Draft')
        self.activity(300,400,'Editor',title='Review')
        r=insight(self.t,self.a,self.b,{'type':'top'});index=next(i for i,v in enumerate(r['series']) if v['name']=='Editor')
        result=inspect(self.t,r['snapshot'],index)
        narrowed=refine(self.t,result['snapshot'],{**result['definition'],'query':'title:Draft','timeline':'all'})
        self.assertEqual(narrowed['total'],1);self.assertEqual(narrowed['items'][0]['group_name'],'Editor')
        self.assertEqual(preview(self.t,narrowed['snapshot'],None)['seconds'],100)
    def test_refine_clips_and_subtracts_new_tags_without_mutating_source_records(self):
        self.activity(0,300);r=insight(self.t,self.a,self.b,{'type':'top'});result=inspect(self.t,r['snapshot'],0)
        self.tag(100,200,['New'])
        narrowed=refine(self.t,result['snapshot'],{**result['definition'],'since':self.a+50,'until':self.a+250,'untagged':True})
        self.assertEqual(narrowed['seconds'],100);self.assertEqual(narrowed['total'],2)
        self.assertEqual(self.t.activities(self.a,self.b,'applications')[0]['seconds'],300)
    def test_timesheet_date_cell_only_drills_that_bucket(self):
        self.activity(0,100);self.activity(86400,86500)
        self.tag(0,100,['Work']);self.tag(86400,86500,['Work'])
        r=sheet(self.t,self.a,self.b+86400,{'total_by':'day'})
        result=usage(self.t,r['snapshot'],{'row_keys':[r['matrix'][0]['key']],'bucket':'2026-12-03'})
        self.assertEqual(result['seconds'],100);self.assertEqual(result['work_seconds'],100)
        self.assertTrue(all(v['start']>=self.b for v in result['items']))
        with self.assertRaises(PolicyError):usage(self.t,r['snapshot'],{'bucket':'2099-01-01'})
    def test_timesheet_metrics_count_union_instead_of_overlapping_groups(self):
        self.tag(0,200,['One'],True);self.tag(100,300,['Two'],True)
        r=sheet(self.t,self.a,self.b)
        self.assertEqual(r['seconds'],400);self.assertEqual(r['summary']['unique_seconds'],300)
        self.assertEqual(r['summary']['billable_seconds'],300)
    def test_chart_indices_and_snapshots_are_strictly_validated(self):
        self.activity(0,100);r=insight(self.t,self.a,self.b,{'type':'top'})
        for series,bucket in [(True,None),(-1,None),(1,None),(0,True),(0,-1),(0,1),(0,'0')]:
            with self.subTest(series=series,bucket=bucket),self.assertRaises(PolicyError):inspect(self.t,r['snapshot'],series,bucket)
        other=TrackingStore(Store(tempfile.mkdtemp(dir=self.temp.name)))
        try:
            with self.assertRaises(PolicyError):inspect(other,r['snapshot'],0)
        finally:other.close();other.store.db.close()
    def test_bucket_clipping_does_not_reapply_duration_filter_to_shorter_pieces(self):
        self.activity(86340,86460)
        r=insight(self.t,self.a,self.b+86400,{'type':'top','query':'duration>=90s'})
        self.assertEqual(r['series'][0]['values'],[60,60])
        self.assertEqual(inspect(self.t,r['snapshot'],0,0)['seconds'],60)
        self.assertEqual(inspect(self.t,r['snapshot'],0,1)['seconds'],60)
    def test_drilling_a_chart_does_not_mix_in_later_activity(self):
        first=self.activity(0,100)
        r=insight(self.t,self.a,self.b,{'type':'top'})
        self.t.edit_activity(first,{'end':self.a+150})
        self.activity(150,300)
        found=inspect(self.t,r['snapshot'],0)
        self.assertEqual(found['seconds'],100)
        self.assertTrue(all(v['end']<=self.a+100 for v in found['items']))
    def test_day_drill_uses_calendar_boundaries_across_dst(self):
        with patch.dict(os.environ,{'TZ':'America/New_York'}):
            time.tzset()
            try:
                a,b=day_bounds('2026-03-08');self.assertEqual(b-a,23*3600)
                self.t.add_activity({'start':a,'end':b,'timeline':'applications','group_name':'Editor','title':'Draft'})
                r=insight(self.t,a,b+86400,{'type':'top'})
                result=inspect(self.t,r['snapshot'],0,0)
                self.assertEqual(result['definition']['since'],a);self.assertEqual(result['definition']['until'],b)
                self.assertEqual(result['seconds'],23*3600)
            finally:time.tzset()


if __name__=='__main__':unittest.main()
